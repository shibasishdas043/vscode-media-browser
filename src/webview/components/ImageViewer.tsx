import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  ZoomIn,
  ZoomOut,
  RotateCw,
  FlipHorizontal,
  Minimize,
  Grid
} from 'lucide-react';
import { MediaItem } from '../../types';
import { thumbnailManager } from '../utils/thumbnailManager';

interface ImageViewerProps {
  item: MediaItem;
  prevItem?: MediaItem | null;
  nextItem?: MediaItem | null;
  onDimensionsLoaded: (w: number, h: number) => void;
}

interface TransformState {
  zoom: number;
  rotation: number;
  flipped: boolean;
  panX: number;
  panY: number;
}

export const ImageViewer: React.FC<ImageViewerProps> = ({
  item,
  prevItem,
  nextItem,
  onDimensionsLoaded,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const [checkerboard, setCheckerboard] = useState(true);
  const [fullLoaded, setFullLoaded] = useState(false);
  const [placeholderSrc, setPlaceholderSrc] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const zoomLabelRef = useRef<HTMLSpanElement | null>(null);

  const transformRef = useRef<TransformState>({
    zoom: 1,
    rotation: 0,
    flipped: false,
    panX: 0,
    panY: 0,
  });
  const dragOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isDraggingRef = useRef<boolean>(false);
  const rafRef = useRef<number>(0);
  const willChangeTimerRef = useRef<number | null>(null);

  const flushTransform = useCallback((animate: boolean) => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const el = surfaceRef.current;
      const t = transformRef.current;
      if (el) {
        el.style.transition = animate ? 'transform 0.15s ease-out' : 'none';
        el.style.transform = `translate3d(${t.panX}px, ${t.panY}px, 0) scale(${t.zoom}) rotate(${t.rotation}deg) scaleX(${t.flipped ? -1 : 1})`;
      }
      if (zoomLabelRef.current) {
        zoomLabelRef.current.textContent = `${Math.round(t.zoom * 100)}%`;
      }
    });
  }, []);

  const activateWillChangeTemporarily = useCallback(() => {
    const el = surfaceRef.current;
    if (el) {
      el.style.willChange = 'transform';
    }
    if (willChangeTimerRef.current) {
      clearTimeout(willChangeTimerRef.current);
    }
    willChangeTimerRef.current = window.setTimeout(() => {
      willChangeTimerRef.current = null;
      if (!isDraggingRef.current && surfaceRef.current) {
        surfaceRef.current.style.willChange = 'auto';
      }
    }, 180);
  }, []);

  // Reset transform & resolve instant cached preview when item changes
  useEffect(() => {
    transformRef.current = {
      zoom: 1,
      rotation: 0,
      flipped: false,
      panX: 0,
      panY: 0,
    };
    setIsZoomed(false);
    setFullLoaded(false);

    const immediate = thumbnailManager.getImmediate(item);
    if (immediate && immediate.isCachedThumb) {
      setPlaceholderSrc(immediate.src);
      if (immediate.width && immediate.height) {
        onDimensionsLoaded(immediate.width, immediate.height);
      }
    } else {
      setPlaceholderSrc(null);
    }

    flushTransform(false);
  }, [item, flushTransform, onDimensionsLoaded]);

  // Preload immediate adjacent images (+/- 1) for crisp arrow navigation
  useEffect(() => {
    const preloadImgs: HTMLImageElement[] = [];
    for (const neighbor of [nextItem, prevItem]) {
      if (neighbor && neighbor.type === 'image' && neighbor.id !== item.id) {
        const img = new Image();
        img.decoding = 'async';
        img.src = neighbor.webviewUri;
        preloadImgs.push(img);
      }
    }
    return () => {
      for (const img of preloadImgs) {
        img.src = '';
      }
    };
  }, [item.id, prevItem, nextItem]);

  // Attach non-passive native wheel listener for smooth zoom without passive intervention
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      activateWillChangeTemporarily();

      const delta = e.deltaY < 0 ? 0.15 : -0.15;
      const nextZoom = Math.max(0.2, Math.min(6, transformRef.current.zoom + delta));
      transformRef.current.zoom = nextZoom;
      setIsZoomed(nextZoom > 1);
      flushTransform(false);
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
    };
  }, [activateWillChangeTemporarily, flushTransform]);

  // Clean up animation frames and timers on unmount
  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (willChangeTimerRef.current) clearTimeout(willChangeTimerRef.current);
    };
  }, []);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return;
      isDraggingRef.current = true;
      setIsDragging(true);
      dragOriginRef.current = {
        x: e.clientX - transformRef.current.panX,
        y: e.clientY - transformRef.current.panY,
      };
      if (surfaceRef.current) {
        surfaceRef.current.style.willChange = 'transform';
      }

      const onWindowMove = (moveEv: MouseEvent) => {
        if (!isDraggingRef.current) return;
        transformRef.current.panX = moveEv.clientX - dragOriginRef.current.x;
        transformRef.current.panY = moveEv.clientY - dragOriginRef.current.y;
        flushTransform(false);
      };

      const onWindowUp = () => {
        isDraggingRef.current = false;
        setIsDragging(false);
        if (surfaceRef.current) {
          surfaceRef.current.style.willChange = 'auto';
        }
        window.removeEventListener('mousemove', onWindowMove);
        window.removeEventListener('mouseup', onWindowUp);
      };

      window.addEventListener('mousemove', onWindowMove);
      window.addEventListener('mouseup', onWindowUp);
    },
    [flushTransform]
  );

  const handleZoomIn = useCallback(() => {
    activateWillChangeTemporarily();
    const nextZoom = Math.min(transformRef.current.zoom + 0.25, 5);
    transformRef.current.zoom = nextZoom;
    setIsZoomed(nextZoom > 1);
    flushTransform(true);
  }, [activateWillChangeTemporarily, flushTransform]);

  const handleZoomOut = useCallback(() => {
    activateWillChangeTemporarily();
    const nextZoom = Math.max(transformRef.current.zoom - 0.25, 0.25);
    transformRef.current.zoom = nextZoom;
    setIsZoomed(nextZoom > 1);
    flushTransform(true);
  }, [activateWillChangeTemporarily, flushTransform]);

  const handleResetZoom = useCallback(() => {
    activateWillChangeTemporarily();
    transformRef.current = {
      zoom: 1,
      rotation: 0,
      flipped: false,
      panX: 0,
      panY: 0,
    };
    setIsZoomed(false);
    flushTransform(true);
  }, [activateWillChangeTemporarily, flushTransform]);

  const handleRotate = useCallback(() => {
    activateWillChangeTemporarily();
    transformRef.current.rotation = (transformRef.current.rotation + 90) % 360;
    flushTransform(true);
  }, [activateWillChangeTemporarily, flushTransform]);

  const handleFlip = useCallback(() => {
    activateWillChangeTemporarily();
    transformRef.current.flipped = !transformRef.current.flipped;
    flushTransform(true);
  }, [activateWillChangeTemporarily, flushTransform]);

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
      onMouseDown={handleMouseDown}
    >
      {/* Floating Image Control Bar */}
      <div className="viewer-floating-toolbar" onMouseDown={(e) => e.stopPropagation()}>
        <button className="viewer-tool-btn" onClick={handleZoomOut} title="Zoom Out (-)">
          <ZoomOut size={13} />
        </button>
        <span ref={zoomLabelRef} className="viewer-zoom-label">
          100%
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
          onClick={() => setCheckerboard((c) => !c)}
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
          cursor: isZoomed ? (isDragging ? 'grabbing' : 'grab') : 'default',
        }}
      >
        <div
          ref={surfaceRef}
          className={checkerboard ? 'checkerboard-bg' : ''}
          style={{
            position: 'relative',
            display: 'inline-block',
            borderRadius: 4,
            border: '1px solid rgba(255, 255, 255, 0.08)',
            transformOrigin: 'center center',
            transform: 'translate3d(0px, 0px, 0) scale(1) rotate(0deg) scaleX(1)',
          }}
        >
          {placeholderSrc && !fullLoaded && (
            <img
              src={placeholderSrc}
              alt=""
              aria-hidden="true"
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                userSelect: 'none',
                pointerEvents: 'none',
              }}
            />
          )}
          <img
            key={item.id}
            src={item.webviewUri}
            alt={item.name}
            decoding="async"
            style={{
              display: 'block',
              maxWidth: '80vw',
              maxHeight: '75vh',
              objectFit: 'contain',
              userSelect: 'none',
              pointerEvents: 'none',
              opacity: fullLoaded || !placeholderSrc ? 1 : 0,
            }}
            onLoad={(e) => {
              setFullLoaded(true);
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
