import React, { useState, useRef, useEffect } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCw,
  FlipHorizontal,
  Maximize,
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
      <div
        style={{
          position: 'absolute',
          top: 16,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          background: 'rgba(15, 15, 24, 0.85)',
          backdropFilter: 'blur(10px)',
          padding: '6px 12px',
          borderRadius: 'var(--mb-radius-xl)',
          border: '1px solid rgba(255, 255, 255, 0.15)',
          zIndex: 30,
        }}
      >
        <button className="btn-icon" onClick={handleZoomOut} title="Zoom Out (Scroll Down)">
          <ZoomOut size={14} />
        </button>
        <span style={{ fontSize: 11, minWidth: 42, textAlign: 'center', opacity: 0.9 }}>
          {Math.round(zoom * 100)}%
        </span>
        <button className="btn-icon" onClick={handleZoomIn} title="Zoom In (Scroll Up)">
          <ZoomIn size={14} />
        </button>
        <button className="btn-icon" onClick={handleResetZoom} title="Reset Zoom & Orientation">
          <Minimize size={14} />
        </button>

        <div style={{ width: 1, height: 16, background: 'rgba(255,255,255,0.2)', margin: '0 4px' }} />

        <button className="btn-icon" onClick={handleRotate} title="Rotate 90° Clockwise">
          <RotateCw size={14} />
        </button>
        <button className="btn-icon" onClick={handleFlip} title="Flip Horizontally">
          <FlipHorizontal size={14} />
        </button>
        <button
          className={`btn-icon ${checkerboard ? 'active' : ''}`}
          onClick={() => setCheckerboard(!checkerboard)}
          title="Toggle Transparency Checkerboard"
        >
          <Grid size={14} />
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

