import React, { useState, useRef, useEffect } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCw,
  FlipHorizontal,
  Minimize,
  Grid
} from 'lucide-react';
import { MediaItem } from '../../types';

interface ImageViewerProps {
  item: MediaItem;
  onDimensionsLoaded: (w: number, h: number) => void;
}

export const ImageViewer: React.FC<ImageViewerProps> = ({ item, onDimensionsLoaded }) => {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [checkerboard, setCheckerboard] = useState(true);

  const containerRef = useRef<HTMLDivElement | null>(null);

  // Reset transform when item changes
  useEffect(() => {
    setZoom(1);
    setRotation(0);
    setFlipped(false);
    setPan({ x: 0, y: 0 });
  }, [item.id]);

  const handleZoomIn = () => setZoom((z) => Math.min(z + 0.25, 5));
  const handleZoomOut = () => setZoom((z) => Math.max(z - 0.25, 0.25));
  const handleResetZoom = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setRotation(0);
    setFlipped(false);
  };
  const handleRotate = () => setRotation((r) => (r + 90) % 360);
  const handleFlip = () => setFlipped((f) => !f);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    setZoom((z) => Math.max(0.2, Math.min(6, z + delta)));
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button === 0) {
      setIsDragging(true);
      setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging) {
      setPan({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      });
    }
  };

  const handleMouseUp = () => setIsDragging(false);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        overflow: 'hidden',
      }}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      {/* Floating Image Control Bar */}
      <div className="viewer-floating-toolbar">
        <button className="viewer-tool-btn" onClick={handleZoomOut} title="Zoom Out (-)">
          <ZoomOut size={13} />
        </button>
        <span className="viewer-zoom-label">
          {Math.round(zoom * 100)}%
        </span>
        <button className="viewer-tool-btn" onClick={handleZoomIn} title="Zoom In (+)">
          <ZoomIn size={13} />
        </button>
        <button className="viewer-tool-btn" onClick={handleResetZoom} title="Reset Zoom & Orientation">
          <Minimize size={13} />
        </button>

        <div className="viewer-toolbar-divider" />

        <button className="viewer-tool-btn" onClick={handleRotate} title="Rotate 90°">
          <RotateCw size={13} />
        </button>
        <button className="viewer-tool-btn" onClick={handleFlip} title="Flip Horizontally">
          <FlipHorizontal size={13} />
        </button>
        <button
          className={`viewer-tool-btn ${checkerboard ? 'active' : ''}`}
          onClick={() => setCheckerboard(!checkerboard)}
          title="Toggle Checkerboard Transparency"
        >
          <Grid size={13} />
        </button>
      </div>

      {/* Image Display Surface */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: zoom > 1 ? (isDragging ? 'grabbing' : 'grab') : 'default',
        }}
      >
        <div
          className={checkerboard ? 'checkerboard-bg' : ''}
          style={{
            display: 'inline-block',
            borderRadius: 6,
            overflow: 'hidden',
            boxShadow: '0 10px 40px rgba(0,0,0,0.5)',
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg) scaleX(${flipped ? -1 : 1})`,
            transition: isDragging ? 'none' : 'transform 0.15s ease-out',
            transformOrigin: 'center center',
          }}
        >
          <img
            src={item.webviewUri}
            alt={item.name}
            style={{
              display: 'block',
              maxWidth: '80vw',
              maxHeight: '75vh',
              objectFit: 'contain',
              userSelect: 'none',
              pointerEvents: 'none',
            }}
            onLoad={(e) => {
              const img = e.currentTarget;
              if (img.naturalWidth && img.naturalHeight) {
                onDimensionsLoaded(img.naturalWidth, img.naturalHeight);
              }
            }}
          />
        </div>
      </div>
    </div>
  );
};
