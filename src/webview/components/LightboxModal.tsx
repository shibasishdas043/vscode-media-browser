import React, { useState, useEffect } from 'react';
import {
  X,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FolderOpen,
  Copy,
  Trash2,
  Code,
  FileText,
  Info,
  Check,
  Box
} from 'lucide-react';
import { MediaItem } from '../../types';
import { vscode } from '../vscode';
import { ImageViewer } from './ImageViewer';
import { VideoPlayer } from './VideoPlayer';
import { AudioPlayer } from './AudioPlayer';
import { SvgViewer } from './SvgViewer';
import { FontViewer } from './FontViewer';

interface LightboxModalProps {
  item: MediaItem;
  currentIndex: number;
  totalItems: number;
  onClose: () => void;
  onNext: () => void;
  onPrev: () => void;
  svgCode?: string;
}

export const LightboxModal: React.FC<LightboxModalProps> = ({
  item,
  currentIndex,
  totalItems,
  onClose,
  onNext,
  onPrev,
  svgCode,
}) => {
  const [dimensions, setDimensions] = useState<{ w: number; h: number } | null>(null);
  const [copiedAction, setCopiedAction] = useState<string | null>(null);

  // Reset dimensions when item changes
  useEffect(() => {
    setDimensions(null);
  }, [item.id]);

  // Global keydown handler for Lightbox
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if user is typing in textarea or input
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) {
        return;
      }

      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        onNext();
      } else if (e.key === 'ArrowLeft') {
        onPrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, onNext, onPrev]);

  const copyText = (text: string, actionId: string, successMsg: string) => {
    vscode.postMessage({
      type: 'copyToClipboard',
      text,
      message: successMsg,
    });
    setCopiedAction(actionId);
    setTimeout(() => setCopiedAction(null), 2000);
  };

  const getAspectRatio = (w: number, h: number) => {
    const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
    const divisor = gcd(w, h);
    return `${w / divisor}:${h / divisor}`;
  };

  return (
    <div className="lightbox-overlay" onClick={onClose}>
      {/* Header */}
      <div className="lightbox-header" onClick={(e) => e.stopPropagation()}>
        <div className="lightbox-title-box">
          <span className={`type-badge badge-${item.type}`} style={{ position: 'static' }}>
            {item.extension.replace('.', '') || item.type}
          </span>
          <span style={{ fontWeight: 600, fontSize: 14 }}>{item.name}</span>
          <span style={{ fontSize: 12, opacity: 0.5 }}>
            ({currentIndex + 1} of {totalItems})
          </span>
        </div>

        <button className="btn-icon" onClick={onClose} title="Close Lightbox (Esc)">
          <X size={16} />
        </button>
      </div>

      {/* Main Area */}
      <div className="lightbox-main" onClick={(e) => e.stopPropagation()}>
        {/* Navigation Arrows */}
        {totalItems > 1 && (
          <>
            <button
              className="lightbox-nav-btn lightbox-prev"
              onClick={onPrev}
              title="Previous Item (Left Arrow)"
            >
              <ChevronLeft size={22} />
            </button>
            <button
              className="lightbox-nav-btn lightbox-next"
              onClick={onNext}
              title="Next Item (Right Arrow)"
            >
              <ChevronRight size={22} />
            </button>
          </>
        )}

        {/* Dynamic Center Viewer */}
        <div className="lightbox-viewer-area">
          {item.type === 'image' ? (
            <ImageViewer
              item={item}
              onDimensionsLoaded={(w, h) => setDimensions({ w, h })}
            />
          ) : item.type === 'video' ? (
            <VideoPlayer
              item={item}
              onDimensionsLoaded={(w, h) => setDimensions({ w, h })}
            />
          ) : item.type === 'audio' ? (
            <AudioPlayer item={item} />
          ) : item.type === 'svg' ? (
            <SvgViewer item={item} svgCode={svgCode} />
          ) : item.type === 'font' ? (
            <FontViewer item={item} />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
              <Box size={64} color="var(--mb-accent)" />
              <div style={{ fontSize: 16, fontWeight: 500 }}>3D Asset: {item.name}</div>
              <button
                className="btn btn-primary"
                onClick={() => vscode.postMessage({ type: 'openFile', path: item.path })}
              >
                <ExternalLink size={14} />
                <span>Open in VS Code</span>
              </button>
            </div>
          )}
        </div>

        {/* Right Inspector Sidebar */}
        <div className="lightbox-sidebar">
          {/* File Properties */}
          <div>
            <div className="sidebar-section-title">
              <Info size={12} style={{ display: 'inline', marginRight: 4, verticalAlign: 'text-bottom' }} />
              File Properties
            </div>

            <div className="meta-property-row">
              <span className="meta-prop-label">Name</span>
              <span className="meta-prop-val">{item.name}</span>
            </div>

            <div className="meta-property-row">
              <span className="meta-prop-label">Format</span>
              <span className="meta-prop-val">{item.extension.toUpperCase()}</span>
            </div>

            <div className="meta-property-row">
              <span className="meta-prop-label">Size</span>
              <span className="meta-prop-val">{item.formattedSize}</span>
            </div>

            {dimensions && (
              <>
                <div className="meta-property-row">
                  <span className="meta-prop-label">Dimensions</span>
                  <span className="meta-prop-val">{dimensions.w} × {dimensions.h} px</span>
                </div>
                <div className="meta-property-row">
                  <span className="meta-prop-label">Aspect Ratio</span>
                  <span className="meta-prop-val">{getAspectRatio(dimensions.w, dimensions.h)}</span>
                </div>
                <div className="meta-property-row">
                  <span className="meta-prop-label">Megapixels</span>
                  <span className="meta-prop-val">
                    {((dimensions.w * dimensions.h) / 1000000).toFixed(2)} MP
                  </span>
                </div>
              </>
            )}

            <div className="meta-property-row">
              <span className="meta-prop-label">MIME Type</span>
              <span className="meta-prop-val" style={{ fontSize: 11 }}>{item.mimeType}</span>
            </div>

            <div className="meta-property-row">
              <span className="meta-prop-label">Modified</span>
              <span className="meta-prop-val" style={{ fontSize: 11 }}>{item.formattedDate}</span>
            </div>

            <div className="meta-property-row" style={{ flexDirection: 'column', gap: 4, borderBottom: 'none' }}>
              <span className="meta-prop-label">Path</span>
              <span
                className="meta-prop-val"
                style={{
                  fontSize: 11,
                  fontFamily: 'monospace',
                  textAlign: 'left',
                  background: 'rgba(0,0,0,0.3)',
                  padding: 6,
                  borderRadius: 4,
                  userSelect: 'text',
                  WebkitUserSelect: 'text',
                }}
              >
                {item.relativePath}
              </span>
            </div>
          </div>

          {/* Quick Copy Snippets */}
          <div>
            <div className="sidebar-section-title">
              <Copy size={12} style={{ display: 'inline', marginRight: 4, verticalAlign: 'text-bottom' }} />
              Quick Copy
            </div>
            <div className="copy-action-list">
              <button
                className="btn btn-secondary"
                onClick={() =>
                  copyText(item.relativePath, 'relPath', `Copied relative path: ${item.relativePath}`)
                }
              >
                {copiedAction === 'relPath' ? <Check size={13} color="#34d399" /> : <Copy size={13} />}
                <span>Copy Relative Path</span>
              </button>

              <button
                className="btn btn-secondary"
                onClick={() =>
                  copyText(item.path, 'absPath', `Copied absolute path: ${item.path}`)
                }
              >
                {copiedAction === 'absPath' ? <Check size={13} color="#34d399" /> : <Copy size={13} />}
                <span>Copy Full Path</span>
              </button>

              {item.type === 'image' || item.type === 'svg' ? (
                <>
                  <button
                    className="btn btn-secondary"
                    onClick={() =>
                      copyText(
                        `![${item.name}](${item.relativePath.replace(/\\/g, '/')})`,
                        'md',
                        'Copied Markdown image syntax'
                      )
                    }
                  >
                    {copiedAction === 'md' ? <Check size={13} color="#34d399" /> : <FileText size={13} />}
                    <span>Copy Markdown ![]()</span>
                  </button>

                  <button
                    className="btn btn-secondary"
                    onClick={() =>
                      copyText(
                        `<img src="${item.relativePath.replace(/\\/g, '/')}" alt="${item.name}" />`,
                        'html',
                        'Copied HTML img tag'
                      )
                    }
                  >
                    {copiedAction === 'html' ? <Check size={13} color="#34d399" /> : <Code size={13} />}
                    <span>Copy HTML &lt;img /&gt;</span>
                  </button>
                </>
              ) : null}
            </div>
          </div>

          {/* File Operations */}
          <div>
            <div className="sidebar-section-title">Operations</div>
            <div className="copy-action-list">
              <button
                className="btn btn-primary"
                onClick={() => vscode.postMessage({ type: 'openFile', path: item.path })}
              >
                <ExternalLink size={13} />
                <span>Open in VS Code</span>
              </button>

              <button
                className="btn btn-secondary"
                onClick={() => vscode.postMessage({ type: 'revealInExplorer', path: item.path })}
              >
                <FolderOpen size={13} />
                <span>Reveal in Explorer</span>
              </button>

              <button
                className="btn btn-secondary"
                onClick={() => vscode.postMessage({ type: 'revealInOS', path: item.path })}
              >
                <FolderOpen size={13} />
                <span>Reveal in OS</span>
              </button>

              <button
                className="btn btn-secondary"
                style={{ color: '#f87171', borderColor: 'rgba(248, 113, 113, 0.3)' }}
                onClick={() => {
                  vscode.postMessage({ type: 'deleteFile', path: item.path });
                  onClose();
                }}
              >
                <Trash2 size={13} />
                <span>Move to Trash</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

