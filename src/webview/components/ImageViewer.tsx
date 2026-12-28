import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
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

const MIN_ZOOM = 0.2;
const MAX_ZOOM = 6;
const WHEEL_ZOOM_FACTOR = 1.15;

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
  const [fullError, setFullError] = useState(false);
  const [placeholderSrc, setPlaceholderSrc] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const fullImgRef = useRef<HTMLImageElement | null>(null);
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
  const cleanupDragRef = useRef<(() => void) | null>(null);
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

  const applyZoomAtPoint = useCallback(
    (nextZoomRaw: number, clientX: number | null, clientY: number | null, animate: boolean) => {
      const t = transformRef.current;
      const oldZoom = t.zoom;
      const nextZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoomRaw));
      if (nextZoom === oldZoom) return;

      if (clientX !== null && clientY !== null && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const mx = clientX - cx;
        const my = clientY - cy;
        const scaleRatio = nextZoom / oldZoom;
        t.panX = t.panX + (mx - t.panX) * (1 - scaleRatio);
        t.panY = t.panY + (my - t.panY) * (1 - scaleRatio);
      }

      t.zoom = nextZoom;
      setIsZoomed(nextZoom > 1);
      flushTransform(animate);
    },
    [flushTransform]
  );

  // Reset transform & resolve instant cached preview before paint when item changes
  useLayoutEffect(() => {
    if (cleanupDragRef.current) {
      cleanupDragRef.current();
    }

    transformRef.current = {
      zoom: 1,
      rotation: 0,
      flipped: false,
      panX: 0,
      panY: 0,
    };
    setIsZoomed(false);
    setFullError(false);

    const img = fullImgRef.current;
    const alreadyLoaded = Boolean(img && img.complete && img.naturalWidth > 0);
    setFullLoaded(alreadyLoaded);

    const immediate = thumbnailManager.getImmediate(item);
    if (immediate && immediate.isCachedThumb) {
      setPlaceholderSrc(immediate.src);
      if (immediate.width && immediate.height) {
        onDimensionsLoaded(immediate.width, immediate.height);
      }
    } else {
      setPlaceholderSrc(null);
    }

    if (surfaceRef.current) {
      surfaceRef.current.style.transition = 'none';
      surfaceRef.current.style.transform = 'translate3d(0px, 0px, 0) scale(1) rotate(0deg) scaleX(1)';
    }
    if (zoomLabelRef.current) {
      zoomLabelRef.current.textContent = '100%';
    }
  }, [item, onDimensionsLoaded]);

  // Preload immediate adjacent images (+/- 1) for instant arrow navigation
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

  // Attach non-passive native wheel listener for smooth cursor-centered multiplicative zoom
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      activateWillChangeTemporarily();

      const factor = e.deltaY < 0 ? WHEEL_ZOOM_FACTOR : 1 / WHEEL_ZOOM_FACTOR;
      applyZoomAtPoint(transformRef.current.zoom * factor, e.clientX, e.clientY, false);
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
    };
  }, [activateWillChangeTemporarily, applyZoomAtPoint]);

  // Clean up animation frames, timers, and active drag listeners on unmount
  useEffect(() => {
    return () => {
      if (cleanupDragRef.current) cleanupDragRef.current();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (willChangeTimerRef.current) clearTimeout(willChangeTimerRef.current);
    };
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      if (cleanupDragRef.current) {
        cleanupDragRef.current();
      }

      isDraggingRef.current = true;
      if (transformRef.current.zoom > 1) {
        setIsDragging(true);
      }
      dragOriginRef.current = {
        x: e.clientX - transformRef.current.panX,
        y: e.clientY - transformRef.current.panY,
      };
      let moved = false;

      const onWindowMove = (moveEv: PointerEvent) => {
        if (!isDraggingRef.current) return;
        if (!moved) {
          moved = true;
          if (surfaceRef.current) {
            surfaceRef.current.style.willChange = 'transform';
          }
        }
        transformRef.current.panX = moveEv.clientX - dragOriginRef.current.x;
        transformRef.current.panY = moveEv.clientY - dragOriginRef.current.y;
        flushTransform(false);
      };

      const finishDrag = () => {
        isDraggingRef.current = false;
        setIsDragging(false);
        if (moved && surfaceRef.current) {
          surfaceRef.current.style.willChange = 'auto';
        }
        window.removeEventListener('pointermove', onWindowMove);
        window.removeEventListener('pointerup', finishDrag);
        window.removeEventListener('pointercancel', finishDrag);
        window.removeEventListener('blur', finishDrag);
        cleanupDragRef.current = null;
      };

      cleanupDragRef.current = finishDrag;
      window.addEventListener('pointermove', onWindowMove);
      window.addEventListener('pointerup', finishDrag);
      window.addEventListener('pointercancel', finishDrag);
      window.addEventListener('blur', finishDrag);
    },
    [flushTransform]
  );

  const handleDoubleClick = useCallback(
    (e: React.MouseEvent) => {
      activateWillChangeTemporarily();
      if (transformRef.current.zoom > 1.05) {
        transformRef.current = {
          ...transformRef.current,
          zoom: 1,
          panX: 0,
          panY: 0,
        };
        setIsZoomed(false);
        flushTransform(true);
      } else {
        applyZoomAtPoint(2, e.clientX, e.clientY, true);
      }
    },
    [activateWillChangeTemporarily, applyZoomAtPoint, flushTransform]
  );

  const handleZoomIn = useCallback(() => {
    activateWillChangeTemporarily();
    applyZoomAtPoint(transformRef.current.zoom * 1.25, null, null, true);
  }, [activateWillChangeTemporarily, applyZoomAtPoint]);

  const handleZoomOut = useCallback(() => {
    activateWillChangeTemporarily();
    applyZoomAtPoint(transformRef.current.zoom / 1.25, null, null, true);
  }, [activateWillChangeTemporarily, applyZoomAtPoint]);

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

  const showPlaceholder = Boolean(placeholderSrc && (!fullLoaded || fullError));
  let placeholderWidth: number | undefined;
  let placeholderHeight: number | undefined;
  if (
    showPlaceholder &&
    item.width &&
    item.height &&
    window.innerWidth > 0 &&
    window.innerHeight > 0
  ) {
    const scale = Math.min(
      1,
      (window.innerWidth * 0.8) / item.width,
      (window.innerHeight * 0.75) / item.height
    );
    placeholderWidth = Math.max(1, Math.round(item.width * scale));
    placeholderHeight = Math.max(1, Math.round(item.height * scale));
  }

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
      onPointerDown={handlePointerDown}
      onDoubleClick={handleDoubleClick}
    >
      {/* Floating Image Control Bar */}
      <div
        className="viewer-floating-toolbar"
        onPointerDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        <button type="button" className="viewer-tool-btn" onClick={handleZoomOut} title="Zoom Out (-)" aria-label="Zoom out">
          <ZoomOut size={13} />
        </button>
        <span ref={zoomLabelRef} className="viewer-zoom-label">
          100%
        </span>
        <button type="button" className="viewer-tool-btn" onClick={handleZoomIn} title="Zoom In (+)" aria-label="Zoom in">
          <ZoomIn size={13} />
        </button>
        <button type="button" className="viewer-tool-btn" onClick={handleResetZoom} title="Reset Zoom & Orientation" aria-label="Reset zoom and orientation">
          <Minimize size={13} />
        </button>

        <div className="viewer-toolbar-divider" />

        <button type="button" className="viewer-tool-btn" onClick={handleRotate} title="Rotate 90°" aria-label="Rotate 90 degrees">
          <RotateCw size={13} />
        </button>
        <button type="button" className="viewer-tool-btn" onClick={handleFlip} title="Flip Horizontally" aria-label="Flip horizontally">
          <FlipHorizontal size={13} />
        </button>
        <button
          type="button"
          className={`viewer-tool-btn ${checkerboard ? 'active' : ''}`}
          onClick={() => setCheckerboard((c) => !c)}
          title="Toggle Checkerboard Transparency"
          aria-label="Toggle checkerboard transparency"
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
          {showPlaceholder && placeholderSrc && (
            <img
              src={placeholderSrc}
              alt=""
              aria-hidden="true"
              style={{
                display: 'block',
                width: placeholderWidth,
                height: placeholderHeight,
                maxWidth: '80vw',
                maxHeight: '75vh',
                objectFit: 'contain',
                userSelect: 'none',
                pointerEvents: 'none',
              }}
            />
          )}
          <img
            key={item.id}
            ref={fullImgRef}
            src={item.webviewUri}
            alt={item.name}
            decoding="async"
            style={{
              display: fullError && placeholderSrc ? 'none' : 'block',
              position: showPlaceholder ? 'absolute' : 'static',
              inset: showPlaceholder ? 0 : undefined,
              width: showPlaceholder ? '100%' : undefined,
              height: showPlaceholder ? '100%' : undefined,
              maxWidth: '80vw',
              maxHeight: '75vh',
              objectFit: 'contain',
              userSelect: 'none',
              pointerEvents: 'none',
              opacity: fullLoaded || !placeholderSrc ? 1 : 0,
            }}
            onLoad={(e) => {
              setFullLoaded(true);
              setFullError(false);
              const img = e.currentTarget;
              if (img.naturalWidth && img.naturalHeight) {
                onDimensionsLoaded(img.naturalWidth, img.naturalHeight);
              }
            }}
            onError={() => {
              setFullError(true);
            }}
          />
        </div>
      </div>
    </div>
  );
};
