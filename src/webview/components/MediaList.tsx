import React, { memo } from 'react';
import {
  ExternalLink,
  Copy,
  FolderOpen,
  Maximize2,
  FileImage,
  Video,
  Music,
  Code,
  Type,
  Box
} from 'lucide-react';
import { MediaItem } from '../../types';
import { vscode } from '../vscode';

interface MediaListProps {
  items: MediaItem[];
  onOpenLightbox: (item: MediaItem) => void;
}

export const MediaList: React.FC<MediaListProps> = memo(({ items, onOpenLightbox }) => {
  const getIconForType = (type: string) => {
    switch (type) {
      case 'image': return <FileImage size={15} color="#38bdf8" />;
      case 'video': return <Video size={15} color="#c084fc" />;
      case 'audio': return <Music size={15} color="#f472b6" />;
      case 'svg': return <Code size={15} color="#34d399" />;
      case 'font': return <Type size={15} color="#fbbf24" />;
      default: return <Box size={15} color="#818cf8" />;
    }
  };

  const copyPath = (pathStr: string) => {
    vscode.postMessage({
      type: 'copyToClipboard',
      text: pathStr,
      message: `Copied path: ${pathStr}`,
    });
  };

  return (
    <div style={{ overflowX: 'auto' }}>
      <table className="media-list-table">
        <thead>
          <tr>
            <th style={{ width: 44 }}></th>
            <th>Name</th>
            <th style={{ width: 100 }}>Type</th>
            <th style={{ width: 100 }}>Size</th>
            <th style={{ width: 140 }}>Modified</th>
            <th style={{ width: 140, textAlign: 'right' }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr
              key={item.id}
              onDoubleClick={() =>
                vscode.postMessage({ type: 'openFile', path: item.path })
              }
              style={{ cursor: 'pointer' }}
            >
              {/* Thumbnail */}
              <td>
                {item.type === 'image' || item.type === 'svg' ? (
                  <img
                    src={item.webviewUri}
                    alt={item.name}
                    className="list-thumb"
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <div
                    className="list-thumb"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {getIconForType(item.type)}
                  </div>
                )}
              </td>

              {/* Name & Relative path */}
              <td onClick={() => onOpenLightbox(item)}>
                <div style={{ fontWeight: 500, color: 'var(--mb-fg)' }}>
                  {item.name}
                </div>
                <div style={{ fontSize: 11, opacity: 0.5, marginTop: 2 }}>
                  {item.relativePath}
                </div>
              </td>

              {/* Type */}
              <td>
                <span className={`type-badge badge-${item.type}`} style={{ position: 'static' }}>
                  {item.extension.replace('.', '') || item.type}
                </span>
              </td>

              {/* Size */}
              <td style={{ color: 'var(--mb-fg)', opacity: 0.75, fontFamily: 'var(--vscode-editor-font-family, monospace)' }}>
                {item.formattedSize}
              </td>

              {/* Modified Date */}
              <td style={{ color: 'var(--mb-fg)', opacity: 0.55 }}>
                {item.formattedDate}
              </td>

              {/* Actions */}
              <td style={{ textAlign: 'right' }}>
                <div style={{ display: 'inline-flex', gap: 4 }} onClick={(e) => e.stopPropagation()}>
                  <button
                    className="btn-icon"
                    onClick={() => copyPath(item.relativePath)}
                    title="Copy relative path"
                    style={{ width: 26, height: 26, padding: 4 }}
                  >
                    <Copy size={12} />
                  </button>
                  <button
                    className="btn-icon"
                    onClick={() =>
                      vscode.postMessage({ type: 'openFile', path: item.path })
                    }
                    title="Open in editor"
                    style={{ width: 26, height: 26, padding: 4 }}
                  >
                    <ExternalLink size={12} />
                  </button>
                  <button
                    className="btn-icon"
                    onClick={() =>
                      vscode.postMessage({ type: 'revealInOS', path: item.path })
                    }
                    title="Reveal in OS"
                    style={{ width: 26, height: 26, padding: 4 }}
                  >
                    <FolderOpen size={12} />
                  </button>
                  <button
                    className="btn-icon"
                    onClick={() => onOpenLightbox(item)}
                    title="Open Inspector"
                    style={{ width: 26, height: 26, padding: 4 }}
                  >
                    <Maximize2 size={12} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
});

MediaList.displayName = 'MediaList';
