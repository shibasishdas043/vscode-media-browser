import React, { useRef, useState, useEffect } from 'react';
import {
  Maximize2,
  ExternalLink,
  Copy,
  FolderOpen,
  Play,
  Pause,
  Music,
  Code,
  Type,
  Box,
  Image as ImageIcon
} from 'lucide-react';
import { MediaItem } from '../../types';
import { vscode } from '../vscode';

interface MediaCardProps {
  item: MediaItem;
  checkerboard: boolean;
  fitMode: 'cover' | 'contain';
  onOpenLightbox: (item: MediaItem) => void;
}

export const MediaCard: React.FC<MediaCardProps> = ({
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

  // For font files, register @font-face dynamically in the document head
  useEffect(() => {
    if (item.type === 'font') {
      const fontName = `Font_${item.id.replace(/[^a-zA-Z0-9]/g, '_')}`;
      const styleId = `style_${fontName}`;
      if (!document.getElementById(styleId)) {
        const style = document.createElement('style');
        style.id = styleId;
        style.innerHTML = `
          @font-face {
            font-family: '${fontName}';
            src: url('${item.webviewUri}');
          }
        `;
        document.head.appendChild(style);
      }
    }
  }, [item]);

  // Video hover preview
  const handleMouseEnter = () => {
    if (item.type === 'video' && videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(() => {});
    }
  };

  const handleMouseLeave = () => {
    if (item.type === 'video' && videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
    }
  };

  const toggleAudio = (e: React.MouseEvent) => {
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
  };

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth && img.naturalHeight) {
      setDimensions({ w: img.naturalWidth, h: img.naturalHeight });
    }
  };

  const copyRelativePath = (e: React.MouseEvent) => {
    e.stopPropagation();
    vscode.postMessage({
      type: 'copyToClipboard',
      text: item.relativePath,
      message: `Copied path: ${item.relativePath}`,
    });
  };

  const openInEditor = (e: React.MouseEvent) => {
    e.stopPropagation();
    vscode.postMessage({
      type: 'openFile',
      path: item.path,
    });
  };

  const revealInOS = (e: React.MouseEvent) => {
    e.stopPropagation();
    vscode.postMessage({
      type: 'revealInOS',
      path: item.path,
    });
  };

  const fontStyleFamily = item.type === 'font' ? `Font_${item.id.replace(/[^a-zA-Z0-9]/g, '_')}` : undefined;

  return (
    <div
      className="media-card"
      onClick={() => onOpenLightbox(item)}
      onDoubleClick={openInEditor}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      title={`${item.name} (${item.formattedSize})\nDouble-click to open in VS Code editor\nClick to inspect in Lightbox`}
    >
      {/* Quick Action Overlay (Hover) */}
      <div className="card-actions-overlay">
        <button
          className="card-action-btn"
          onClick={copyRelativePath}
          title="Copy relative path"
        >
          <Copy size={13} />
        </button>
        <button
          className="card-action-btn"
          onClick={openInEditor}
          title="Open in VS Code editor"
        >
          <ExternalLink size={13} />
        </button>
        <button
          className="card-action-btn"
          onClick={revealInOS}
          title="Reveal in File Explorer / OS"
        >
          <FolderOpen size={13} />
        </button>
        <button
          className="card-action-btn"
          onClick={(e) => {
            e.stopPropagation();
            onOpenLightbox(item);
          }}
          title="Open Inspector"
        >
          <Maximize2 size={13} />
        </button>
      </div>

      {/* Thumbnail Area */}
      <div className={`card-thumbnail-wrapper ${checkerboard ? 'checkerboard-bg' : ''}`}>
        {/* Type Badge */}
        <span className={`type-badge badge-${item.type}`}>
          {item.extension.replace('.', '') || item.type}
        </span>

        {/* Media Content */}
        {item.type === 'image' || item.type === 'svg' ? (
          imgError ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: 0.5, gap: 4 }}>
              <ImageIcon size={32} />
              <span style={{ fontSize: 10 }}>Failed to load</span>
            </div>
          ) : (
            <img
              src={item.webviewUri}
              alt={item.name}
              loading="lazy"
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
            <div
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                width: 36,
                height: 36,
                borderRadius: '50%',
                background: 'rgba(0,0,0,0.65)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                pointerEvents: 'none',
              }}
            >
              <Play size={16} fill="currentColor" />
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
              <div className="wave-bar" style={{ animationDelay: '0s' }} />
              <div className="wave-bar" style={{ animationDelay: '0.2s' }} />
              <div className="wave-bar" style={{ animationDelay: '0.4s' }} />
              <div className="wave-bar" style={{ animationDelay: '0.1s' }} />
              <div className="wave-bar" style={{ animationDelay: '0.3s' }} />
            </div>
            <button
              onClick={toggleAudio}
              style={{
                width: 38,
                height: 38,
                borderRadius: '50%',
                background: isPlayingAudio ? '#f472b6' : 'rgba(255,255,255,0.15)',
                border: 'none',
                color: isPlayingAudio ? '#000' : '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
              title={isPlayingAudio ? 'Pause' : 'Play'}
            >
              {isPlayingAudio ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
            </button>
            {audioDuration && (
              <span style={{ fontSize: 10, opacity: 0.7, color: '#f472b6' }}>{audioDuration}</span>
            )}
          </div>
        ) : item.type === 'font' ? (
          <div className="font-card-visual" style={{ fontFamily: fontStyleFamily }}>
            <div className="font-specimen-big">Aa</div>
            <div className="font-specimen-sub">The quick brown fox</div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: 0.6, gap: 6 }}>
            <Box size={36} color="var(--mb-accent)" />
            <span style={{ fontSize: 11 }}>3D Model</span>
          </div>
        )}
      </div>

      {/* Footer Info */}
      <div className="card-details">
        <div className="card-title" title={item.name}>
          {item.name}
        </div>
        <div className="card-meta">
          <span>{item.formattedSize}</span>
          {dimensions ? (
            <span>{dimensions.w}×{dimensions.h}</span>
          ) : (
            <span>{item.type}</span>
          )}
        </div>
      </div>
    </div>
  );
};

