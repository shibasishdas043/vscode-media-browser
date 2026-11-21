import React, { useRef, useState, useEffect, useCallback, memo } from 'react';
import {
  Maximize2,
  ExternalLink,
  Copy,
  FolderOpen,
  Play,
  Pause,
  Box,
  Image as ImageIcon
} from 'lucide-react';
import { MediaItem } from '../../types';
import { vscode } from '../vscode';
import { registerDynamicFontFace } from '../utils/typography';

interface MediaCardProps {
  item: MediaItem;
  checkerboard: boolean;
  fitMode: 'cover' | 'contain';
  onOpenLightbox: (item: MediaItem) => void;
}

export const MediaCard: React.FC<MediaCardProps> = memo(({
  item,
  checkerboard,
  fitMode,
  onOpenLightbox,
}) => {
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioDuration, setAudioDuration] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);
  const [dimensions, setDimensions] = useState<{ w: number; h: number } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (item.type === 'font') {
      registerDynamicFontFace(item.id, item.webviewUri);
    }
  }, [item]);

  const handleMouseEnter = useCallback(() => {
    if (item.type === 'video' && videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(() => {});
    }
  }, [item.type]);

  const handleMouseLeave = useCallback(() => {
    if (item.type === 'video' && videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
    }
  }, [item.type]);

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

  const handleImageLoad = useCallback((e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth && img.naturalHeight) {
      setDimensions({ w: img.naturalWidth, h: img.naturalHeight });
    }
  }, []);

  const copyRelativePath = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    vscode.postMessage({
      type: 'copyToClipboard',
      text: item.relativePath,
      message: `Copied path: ${item.relativePath}`,
    });
  }, [item.relativePath]);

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

  return (
    <div
      className="media-card"
      onClick={() => onOpenLightbox(item)}
      onDoubleClick={openInEditor}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Quick Action Overlay (Hover - Unified frosted toolbar) */}
      <div className="card-actions-overlay" onClick={(e) => e.stopPropagation()}>
        <button
          className="card-action-btn"
          onClick={copyRelativePath}
          title="Copy path"
        >
          <Copy size={12} />
        </button>
        <button
          className="card-action-btn"
          onClick={openInEditor}
          title="Open in editor"
        >
          <ExternalLink size={12} />
        </button>
        <button
          className="card-action-btn"
          onClick={revealInOS}
          title="Reveal in File Explorer"
        >
          <FolderOpen size={12} />
        </button>
        <button
          className="card-action-btn"
          onClick={(e) => {
            e.stopPropagation();
            onOpenLightbox(item);
          }}
          title="Quick preview (Lightbox)"
        >
          <Maximize2 size={12} />
        </button>
      </div>

      {/* Thumbnail Area */}
      <div className={`card-thumbnail-wrapper ${checkerboard ? 'checkerboard-bg' : ''}`}>
        {/* Micro Format Badge (Top Left) */}
        <span className={`type-badge badge-${item.type}`}>
          {extLabel}
        </span>

        {item.type === 'image' || item.type === 'svg' ? (
          imgError ? (
            <div className="card-placeholder-error">
              <ImageIcon size={28} />
              <span>Failed to load</span>
            </div>
          ) : (
            <img
              src={item.webviewUri}
              alt={item.name}
              loading="lazy"
              decoding="async"
              className={`card-img ${fitMode === 'contain' ? 'contain' : ''}`}
              onError={() => setImgError(true)}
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
              preload="metadata"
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
              onEnded={() => setIsPlayingAudio(false)}
              onLoadedMetadata={(e) => {
                const dur = e.currentTarget.duration;
                if (dur) {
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
              onClick={toggleAudio}
              className={`audio-play-btn ${isPlayingAudio ? 'playing' : ''}`}
              title={isPlayingAudio ? 'Pause' : 'Play'}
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
            <div className="font-specimen-sub">The quick brown fox</div>
          </div>
        ) : (
          <div className="card-placeholder-3d">
            <Box size={32} color="var(--mb-accent)" />
            <span>3D Asset</span>
          </div>
        )}
      </div>

      {/* Footer Info */}
      <div className="card-details">
        <div className="card-title" title={item.name}>
          {item.name}
        </div>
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
      </div>
    </div>
  );
});

MediaCard.displayName = 'MediaCard';
