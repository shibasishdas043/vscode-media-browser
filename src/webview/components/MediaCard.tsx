import React, { useRef, useState, useEffect, useLayoutEffect, useCallback, memo } from 'react';
import {
  ExternalLink,
  Copy,
  FolderOpen,
  Play,
  Pause,
  Box,
  Image as ImageIcon,
  Video,
  Music,
  Type
} from 'lucide-react';
import { MediaItem, ViewLayoutMode } from '../../types';
import { vscode } from '../vscode';
import { registerDynamicFontFace } from '../utils/typography';
import { useThumbnail } from '../hooks/useThumbnail';

interface MediaCardProps {
  item: MediaItem;
  viewLayout?: ViewLayoutMode;
  orderIndex?: number;
  isPriority?: boolean;
  checkerboard: boolean;
  fitMode: 'cover' | 'contain';
  onOpenLightbox: (item: MediaItem) => void;
}

function getCompactTypeIcon(type: string, size = 14) {
  switch (type) {
    case 'video': return <Video size={size} color="#94a3b8" />;
    case 'audio': return <Music size={size} color="#94a3b8" />;
    case 'font': return <Type size={size} color="#94a3b8" />;
    case '3d': return <Box size={size} color="var(--mb-accent)" />;
    default: return <ImageIcon size={size} color="#94a3b8" />;
  }
}

export const MediaCard: React.FC<MediaCardProps> = memo(({
  item,
  viewLayout = 'medium',
  orderIndex = 0,
  isPriority = true,
  checkerboard,
  fitMode,
  onOpenLightbox,
}) => {
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioDuration, setAudioDuration] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);
  const [isImgLoaded, setIsImgLoaded] = useState(false);
  const [isInstantImg, setIsInstantImg] = useState(false);
  const [dimensions, setDimensions] = useState<{ w: number; h: number } | null>(
    item.width && item.height ? { w: item.width, h: item.height } : null
  );

  const imgRef = useRef<HTMLImageElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hoverTimeoutRef = useRef<number | null>(null);

  const { thumbSrc, thumbWidth, thumbHeight, isCachedThumb, handleThumbError } = useThumbnail(
    item,
    orderIndex,
    isPriority
  );
  const displaySrc = item.type === 'svg' ? item.webviewUri : thumbSrc;
  const imgStateClass = isInstantImg ? 'instant' : isImgLoaded ? 'loaded' : '';

  const prevItemIdRef = useRef(item.id);
  useLayoutEffect(() => {
    if (prevItemIdRef.current !== item.id) {
      prevItemIdRef.current = item.id;
      setImgError(false);
      setIsImgLoaded(false);
      setIsInstantImg(false);
      setDimensions(
        item.width && item.height ? { w: item.width, h: item.height } : null
      );
    }
  }, [item.id, item.width, item.height]);

  useLayoutEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0) {
      setIsImgLoaded(true);
      setIsInstantImg(true);
    } else if (isCachedThumb && displaySrc?.startsWith('blob:')) {
      setIsInstantImg(true);
      setIsImgLoaded(true);
    }
  }, [displaySrc, isCachedThumb]);

  useEffect(() => {
    if (thumbWidth && thumbHeight) {
      setDimensions((prev) => {
        if (prev && prev.w === thumbWidth && prev.h === thumbHeight) return prev;
        return { w: thumbWidth, h: thumbHeight };
      });
    }
  }, [thumbWidth, thumbHeight]);

  useEffect(() => {
    if (item.type === 'font') {
      registerDynamicFontFace(item.id, item.webviewUri);
    }
  }, [item.id, item.webviewUri, item.type]);

  const handleMouseEnter = useCallback(() => {
    if (item.type === 'video' && videoRef.current) {
      if (hoverTimeoutRef.current) clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.currentTime = 0;
          videoRef.current.play().catch(() => {});
        }
      }, 150);
    }
  }, [item.type]);

  const handleMouseLeave = useCallback(() => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    if (item.type === 'video' && videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
    }
  }, [item.type]);

  useEffect(() => {
    return () => {
      if (hoverTimeoutRef.current) {
        clearTimeout(hoverTimeoutRef.current);
      }
      if (videoRef.current) {
        videoRef.current.pause();
      }
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  const toggleAudio = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (!audioRef.current) return;

    if (isPlayingAudio) {
      audioRef.current.pause();
      setIsPlayingAudio(false);
    } else {
      audioRef.current.play().then(() => {
        setIsPlayingAudio(true);
      }).catch((err) => console.error('Audio play error:', err));
    }
  }, [isPlayingAudio]);

  const handleImageLoad = useCallback(
    (e: React.SyntheticEvent<HTMLImageElement>) => {
      setIsImgLoaded(true);
      if (!thumbWidth || !thumbHeight) {
        const img = e.currentTarget;
        if (img.naturalWidth && img.naturalHeight) {
          setDimensions((prev) => {
            if (prev && prev.w === img.naturalWidth && prev.h === img.naturalHeight) {
              return prev;
            }
            return { w: img.naturalWidth, h: img.naturalHeight };
          });
        }
      }
    },
    [thumbWidth, thumbHeight]
  );

  const onImgError = useCallback(() => {
    if (handleThumbError()) {
      setIsImgLoaded(false);
      setIsInstantImg(false);
    } else {
      setImgError(true);
    }
  }, [handleThumbError]);

  const copyFullPath = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    vscode.postMessage({
      type: 'copyToClipboard',
      text: item.path,
      message: `Copied full path: ${item.path}`,
    });
  }, [item.path]);

  const openInEditor = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    vscode.postMessage({
      type: 'openFile',
      path: item.path,
    });
  }, [item.path]);

  const revealInOS = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    vscode.postMessage({
      type: 'revealInOS',
      path: item.path,
    });
  }, [item.path]);

  const fontStyleFamily = item.type === 'font' ? `Font_${item.id.replace(/[^a-zA-Z0-9]/g, '_')}` : undefined;
  const extLabel = (item.extension.replace('.', '') || item.type).toUpperCase();

  // Compact horizontal list item (Windows Explorer "List" layout)
  if (viewLayout === 'list') {
    return (
      <div
        className="media-card media-card-compact-list"
        onClick={() => onOpenLightbox(item)}
        onDoubleClick={openInEditor}
        title={`${item.name} (${item.formattedSize})`}
      >
        <div className={`compact-list-thumb ${checkerboard ? 'checkerboard-bg' : ''}`}>
          {item.type === 'image' || item.type === 'svg' ? (
            displaySrc && !imgError ? (
              <img
                ref={imgRef}
                src={displaySrc}
                alt={item.name}
                decoding="async"
                className={`compact-list-img ${imgStateClass}`}
                onError={onImgError}
                onLoad={handleImageLoad}
              />
            ) : (
              <ImageIcon size={13} style={{ opacity: 0.25 }} />
            )
          ) : (
            getCompactTypeIcon(item.type, 13)
          )}
        </div>
        <span className="compact-list-name">{item.name}</span>
        <span className="compact-list-size">{item.formattedSize}</span>
      </div>
    );
  }

  // Horizontal tile card (Windows Explorer "Tiles" layout)
  if (viewLayout === 'tiles') {
    return (
      <div
        className="media-card media-card-tile"
        onClick={() => onOpenLightbox(item)}
        onDoubleClick={openInEditor}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        <div className={`tile-thumb-box ${checkerboard ? 'checkerboard-bg' : ''}`}>
          {item.type === 'image' || item.type === 'svg' ? (
            displaySrc && !imgError ? (
              <img
                ref={imgRef}
                src={displaySrc}
                alt={item.name}
                decoding="async"
                className={`card-img ${fitMode === 'contain' ? 'contain' : ''} ${isImgLoaded ? 'loaded' : ''}`}
                onError={onImgError}
                onLoad={handleImageLoad}
              />
            ) : (
              <ImageIcon size={18} style={{ opacity: 0.2 }} />
            )
          ) : item.type === 'font' ? (
            <span style={{ fontFamily: fontStyleFamily, fontSize: 20, fontWeight: 600 }}>Aa</span>
          ) : (
            getCompactTypeIcon(item.type, 20)
          )}
        </div>

        <div className="tile-info">
          <div className="tile-title" title={item.name}>{item.name}</div>
          <div className="tile-sub">
            {extLabel}
            {dimensions ? ` · ${dimensions.w}×${dimensions.h}` : ''}
          </div>
          <div className="tile-meta">{item.formattedSize}</div>
        </div>

        <div className="card-actions-overlay tile-actions" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="card-action-btn" onClick={copyFullPath} title={`Copy full path (${item.path})`} aria-label={`Copy full path for ${item.name}`}>
            <Copy size={12} />
          </button>
          <button type="button" className="card-action-btn" onClick={openInEditor} title="Open in editor" aria-label={`Open ${item.name} in editor`}>
            <ExternalLink size={12} />
          </button>
          <button type="button" className="card-action-btn" onClick={revealInOS} title="Reveal in File Explorer" aria-label={`Reveal ${item.name} in File Explorer`}>
            <FolderOpen size={12} />
          </button>
        </div>
      </div>
    );
  }

  // Full-width content row (Windows Explorer "Content" layout)
  if (viewLayout === 'content') {
    return (
      <div
        className="media-card media-card-content"
        onClick={() => onOpenLightbox(item)}
        onDoubleClick={openInEditor}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        <div className={`content-thumb-box ${checkerboard ? 'checkerboard-bg' : ''}`}>
          {item.type === 'image' || item.type === 'svg' ? (
            displaySrc && !imgError ? (
              <img
                ref={imgRef}
                src={displaySrc}
                alt={item.name}
                decoding="async"
                className={`card-img ${fitMode === 'contain' ? 'contain' : ''} ${isImgLoaded ? 'loaded' : ''}`}
                onError={onImgError}
                onLoad={handleImageLoad}
              />
            ) : (
              <ImageIcon size={20} style={{ opacity: 0.2 }} />
            )
          ) : item.type === 'font' ? (
            <span style={{ fontFamily: fontStyleFamily, fontSize: 22, fontWeight: 600 }}>Aa</span>
          ) : (
            getCompactTypeIcon(item.type, 22)
          )}
        </div>

        <div className="content-main-info">
          <div className="content-title" title={item.name}>{item.name}</div>
          <div className="content-path" title={item.relativePath}>{item.relativePath}</div>
        </div>

        <div className="content-meta-col">
          <span className="content-meta-primary">
            {extLabel}
            {dimensions ? ` · ${dimensions.w}×${dimensions.h} px` : ''}
          </span>
          <span className="content-meta-secondary">Modified: {item.formattedDate}</span>
        </div>

        <div className="content-size-col">{item.formattedSize}</div>

        <div className="content-actions" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="btn-icon" onClick={copyFullPath} title={`Copy full path (${item.path})`} aria-label={`Copy full path for ${item.name}`} style={{ width: 26, height: 26, padding: 4 }}>
            <Copy size={12} />
          </button>
          <button type="button" className="btn-icon" onClick={openInEditor} title="Open in editor" aria-label={`Open ${item.name} in editor`} style={{ width: 26, height: 26, padding: 4 }}>
            <ExternalLink size={12} />
          </button>
          <button type="button" className="btn-icon" onClick={revealInOS} title="Reveal in File Explorer" aria-label={`Reveal ${item.name} in File Explorer`} style={{ width: 26, height: 26, padding: 4 }}>
            <FolderOpen size={12} />
          </button>
        </div>
      </div>
    );
  }

  // Standard Icon Grid cards (Extra large, Large, Medium, Small)
  const isSmallCard = viewLayout === 'small';

  return (
    <div
      className={`media-card ${isSmallCard ? 'media-card-small' : ''}`}
      onClick={() => onOpenLightbox(item)}
      onDoubleClick={openInEditor}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Quick Action Overlay (Hover - Unified floating toolbar) */}
      {!isSmallCard && (
        <div className="card-actions-overlay" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="card-action-btn"
            onClick={copyFullPath}
            title={`Copy full path (${item.path})`}
            aria-label={`Copy full path for ${item.name}`}
          >
            <Copy size={12} />
          </button>
          <button
            type="button"
            className="card-action-btn"
            onClick={openInEditor}
            title="Open in editor"
            aria-label={`Open ${item.name} in editor`}
          >
            <ExternalLink size={12} />
          </button>
          <button
            type="button"
            className="card-action-btn"
            onClick={revealInOS}
            title="Reveal in File Explorer"
            aria-label={`Reveal ${item.name} in File Explorer`}
          >
            <FolderOpen size={12} />
          </button>
        </div>
      )}

      {/* Thumbnail Area */}
      <div className={`card-thumbnail-wrapper ${checkerboard ? 'checkerboard-bg' : ''}`}>
        {!isSmallCard && (
          <span className={`type-badge badge-${item.type}`}>
            {extLabel}
          </span>
        )}

        {item.type === 'image' || item.type === 'svg' ? (
          imgError ? (
            <div className="card-placeholder-error">
              <ImageIcon size={isSmallCard ? 20 : 28} />
              <span>Failed to load</span>
            </div>
          ) : !displaySrc ? (
            <div className="card-thumb-placeholder">
              <ImageIcon size={isSmallCard ? 16 : 20} style={{ opacity: 0.15 }} />
            </div>
          ) : (
            <img
              ref={imgRef}
              src={displaySrc}
              alt={item.name}
              decoding="async"
              className={`card-img ${fitMode === 'contain' ? 'contain' : ''} ${isImgLoaded ? 'loaded' : ''}`}
              onError={onImgError}
              onLoad={handleImageLoad}
            />
          )
        ) : item.type === 'video' ? (
          <>
            <video
              ref={videoRef}
              src={item.webviewUri}
              muted
              playsInline
              loop
              className="card-video"
              preload="none"
            />
            <div className="card-video-play-hint">
              <Play size={15} fill="currentColor" />
            </div>
          </>
        ) : item.type === 'audio' ? (
          <div className="audio-card-visual">
            <audio
              ref={audioRef}
              src={item.webviewUri}
              preload="none"
              onEnded={() => setIsPlayingAudio(false)}
              onLoadedMetadata={(e) => {
                const dur = e.currentTarget.duration;
                if (Number.isFinite(dur) && dur > 0) {
                  const m = Math.floor(dur / 60);
                  const s = Math.floor(dur % 60);
                  setAudioDuration(`${m}:${s < 10 ? '0' : ''}${s}`);
                }
              }}
            />
            <div className="wave-bars">
              <div className={`wave-bar ${isPlayingAudio ? 'animating' : ''}`} style={{ animationDelay: '0s' }} />
              <div className={`wave-bar ${isPlayingAudio ? 'animating' : ''}`} style={{ animationDelay: '0.2s' }} />
              <div className={`wave-bar ${isPlayingAudio ? 'animating' : ''}`} style={{ animationDelay: '0.4s' }} />
              <div className={`wave-bar ${isPlayingAudio ? 'animating' : ''}`} style={{ animationDelay: '0.1s' }} />
              <div className={`wave-bar ${isPlayingAudio ? 'animating' : ''}`} style={{ animationDelay: '0.3s' }} />
            </div>
            <button
              type="button"
              onClick={toggleAudio}
              className={`audio-play-btn ${isPlayingAudio ? 'playing' : ''}`}
              title={isPlayingAudio ? 'Pause' : 'Play'}
              aria-label={isPlayingAudio ? `Pause ${item.name}` : `Play ${item.name}`}
            >
              {isPlayingAudio ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
            </button>
            {audioDuration && (
              <span className="audio-duration-tag">{audioDuration}</span>
            )}
          </div>
        ) : item.type === 'font' ? (
          <div className="font-card-visual" style={{ fontFamily: fontStyleFamily }}>
            <div className="font-specimen-big">Aa</div>
            {!isSmallCard && <div className="font-specimen-sub">The quick brown fox</div>}
          </div>
        ) : (
          <div className="card-placeholder-3d">
            <Box size={isSmallCard ? 22 : 32} color="var(--mb-accent)" />
            {!isSmallCard && <span>3D Asset</span>}
          </div>
        )}
      </div>

      {/* Footer Info */}
      <div className={`card-details ${isSmallCard ? 'card-details-small' : ''}`}>
        <div className="card-title" title={item.name}>
          {item.name}
        </div>
        {!isSmallCard && (
          <div className="card-meta">
            <span className="card-meta-size">{item.formattedSize}</span>
            {dimensions ? (
              <span className="card-meta-dim" title={`${dimensions.w} × ${dimensions.h} px`}>
                {dimensions.w}×{dimensions.h}
              </span>
            ) : audioDuration ? (
              <span className="card-meta-dim">{audioDuration}</span>
            ) : (
              <span className="card-meta-dim">{extLabel}</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

MediaCard.displayName = 'MediaCard';
