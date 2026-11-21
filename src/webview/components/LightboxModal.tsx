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
  Box,
  PanelRight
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
  const [showSidebar, setShowSidebar] = useState<boolean>(true);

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
      } else if (e.key === 'i' || e.key === 'I') {
        setShowSidebar((s) => !s);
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
    setTimeout(() => setCopiedAction(null), 1800);
  };

  const getCleanAspectRatio = (w: number, h: number): string => {
    if (!w || !h) return '';
    const ratio = w / h;

    const standards: [number, string][] = [
      [1, '1:1'],
      [4 / 3, '4:3'],
      [3 / 2, '3:2'],
      [16 / 10, '16:10'],
      [16 / 9, '16:9'],
      [2, '2:1'],
      [21 / 9, '21:9'],
      [3 / 4, '3:4'],
      [2 / 3, '2:3'],
      [9 / 16, '9:16'],
      [10 / 16, '10:16'],
      [1 / 2, '1:2'],
    ];

    for (const [val, label] of standards) {
      if (Math.abs(ratio - val) / val < 0.02) {
        return label;
      }
    }

    const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
    const d = gcd(w, h);
    if (w / d <= 32 && h / d <= 32) {
      return `${w / d}:${h / d}`;
    }

    return `${ratio.toFixed(2)}:1`;
  };

  return (
    <div className="lightbox-overlay" onClick={onClose}>
      {/* Header */}
      <div className="lightbox-header" onClick={(e) => e.stopPropagation()}>
        <div className="lightbox-title-box">
          <span className={`type-badge badge-${item.type}`} style={{ position: 'static' }}>
            {item.extension.replace('.', '') || item.type}
          </span>
          <span className="lightbox-filename" title={item.name}>{item.name}</span>
          <span className="lightbox-counter-badge">
            {currentIndex + 1} / {totalItems}
          </span>
        </div>

        <div className="lightbox-header-actions">
          <button
            className={`btn-icon ${showSidebar ? 'active' : ''}`}
            onClick={() => setShowSidebar(!showSidebar)}
            title={showSidebar ? 'Hide Inspector (I)' : 'Show Inspector (I)'}
          >
            <PanelRight size={15} />
          </button>
          <button className="btn-icon" onClick={onClose} title="Close Lightbox (Esc)">
            <X size={15} />
          </button>
        </div>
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
              <ChevronLeft size={20} />
            </button>
            <button
              className="lightbox-nav-btn lightbox-next"
              onClick={onNext}
              title="Next Item (Right Arrow)"
            >
              <ChevronRight size={20} />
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
              <Box size={56} color="var(--mb-accent)" />
              <div style={{ fontSize: 15, fontWeight: 500 }}>3D Asset: {item.name}</div>
              <button
                className="btn btn-primary"
                onClick={() => vscode.postMessage({ type: 'openFile', path: item.path })}
              >
                <ExternalLink size={13} />
                <span>Open in VS Code</span>
              </button>
            </div>
          )}
        </div>

        {/* Right Inspector Sidebar */}
        <div className={`lightbox-sidebar ${!showSidebar ? 'hidden' : ''}`}>
          {/* File Properties */}
          <div>
            <div className="sidebar-section-title">
              <Info size={11} style={{ display: 'inline', marginRight: 4, verticalAlign: 'text-bottom' }} />
              File Properties
            </div>

            <div className="meta-property-row">
              <span className="meta-prop-label">Name</span>
              <span className="meta-prop-val">{item.name}</span>
            </div>

            <div className="meta-property-row">
              <span className="meta-prop-label">Format</span>
              <span className="meta-prop-val">{(item.extension.replace('.', '') || item.type).toUpperCase()}</span>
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
                  <span className="meta-prop-val">{getCleanAspectRatio(dimensions.w, dimensions.h)}</span>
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

            {/* Path with micro-copy button */}
            <div className="meta-property-path">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <span className="meta-prop-label">Path</span>
                <button
                  className="btn-icon-micro"
                  onClick={() => copyText(item.relativePath, 'pathInline', `Copied path`)}
                  title="Copy relative path"
                >
                  {copiedAction === 'pathInline' ? <Check size={11} color="#34d399" /> : <Copy size={11} />}
                </button>
              </div>
              <div className="meta-path-code" title={item.relativePath}>
                {item.relativePath}
              </div>
            </div>
          </div>

          {/* Quick Copy Grid */}
          <div>
            <div className="sidebar-section-title">
              <Copy size={11} style={{ display: 'inline', marginRight: 4, verticalAlign: 'text-bottom' }} />
              Quick Copy
            </div>
            <div className="copy-action-grid">
              <button
                className="btn-compact"
                onClick={() =>
                  copyText(item.relativePath, 'relPath', `Copied relative path`)
                }
                title={item.relativePath}
              >
                {copiedAction === 'relPath' ? <Check size={12} color="#34d399" /> : <Copy size={12} />}
                <span>Relative Path</span>
              </button>

              <button
                className="btn-compact"
                onClick={() =>
                  copyText(item.path, 'absPath', `Copied full path`)
                }
                title={item.path}
              >
                {copiedAction === 'absPath' ? <Check size={12} color="#34d399" /> : <Copy size={12} />}
                <span>Full Path</span>
              </button>

              {(item.type === 'image' || item.type === 'svg') && (
                <>
                  <button
                    className="btn-compact"
                    onClick={() =>
                      copyText(
                        `![${item.name}](${item.relativePath.replace(/\\/g, '/')})`,
                        'md',
                        'Copied Markdown syntax'
                      )
                    }
                  >
                    {copiedAction === 'md' ? <Check size={12} color="#34d399" /> : <FileText size={12} />}
                    <span>Markdown</span>
                  </button>

                  <button
                    className="btn-compact"
                    onClick={() =>
                      copyText(
                        `<img src="${item.relativePath.replace(/\\/g, '/')}" alt="${item.name}" />`,
                        'html',
                        'Copied HTML tag'
                      )
                    }
                  >
                    {copiedAction === 'html' ? <Check size={12} color="#34d399" /> : <Code size={12} />}
                    <span>HTML &lt;img&gt;</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Actions & Operations */}
          <div>
            <div className="sidebar-section-title">Actions</div>
            <div className="operations-list">
              <button
                className="btn-primary-action"
                onClick={() => vscode.postMessage({ type: 'openFile', path: item.path })}
              >
                <ExternalLink size={13} />
                <span>Open in Editor</span>
              </button>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                <button
                  className="btn-compact"
                  onClick={() => vscode.postMessage({ type: 'revealInExplorer', path: item.path })}
                >
                  <FolderOpen size={12} />
                  <span>Explorer</span>
                </button>

                <button
                  className="btn-compact"
                  onClick={() => vscode.postMessage({ type: 'revealInOS', path: item.path })}
                >
                  <ExternalLink size={12} />
                  <span>File Manager</span>
                </button>
              </div>

              <button
                className="btn-danger-ghost"
                onClick={() => {
                  vscode.postMessage({ type: 'deleteFile', path: item.path });
                  onClose();
                }}
              >
                <Trash2 size={12} />
                <span>Move to Trash</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
