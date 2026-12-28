import React, { memo, useCallback, useLayoutEffect, useEffect, useRef, useState } from 'react';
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
import { useVirtualList } from '../hooks/useVirtualizer';
import { useThumbnail } from '../hooks/useThumbnail';

interface MediaListProps {
  items: MediaItem[];
  scrollContainerRef: React.RefObject<HTMLElement | null>;
  scrollResetKey?: string;
  onOpenLightbox: (item: MediaItem) => void;
}

const LIST_ROW_HEIGHT = 53;

function getIconForType(type: string) {
  switch (type) {
    case 'image': return <FileImage size={15} color="#94a3b8" />;
    case 'video': return <Video size={15} color="#94a3b8" />;
    case 'audio': return <Music size={15} color="#94a3b8" />;
    case 'svg': return <Code size={15} color="#94a3b8" />;
    case 'font': return <Type size={15} color="#94a3b8" />;
    default: return <Box size={15} color="#94a3b8" />;
  }
}

interface MediaListRowProps {
  item: MediaItem;
  orderIndex: number;
  isPriority: boolean;
  onOpenLightbox: (item: MediaItem) => void;
  onCopyPath: (pathStr: string) => void;
}

const MediaListRow: React.FC<MediaListRowProps> = memo(({
  item,
  orderIndex,
  isPriority,
  onOpenLightbox,
  onCopyPath,
}) => {
  const { thumbSrc, handleThumbError } = useThumbnail(item, orderIndex, isPriority);
  const [imgError, setImgError] = useState(false);
  const displaySrc = item.type === 'svg' ? item.webviewUri : thumbSrc;

  useEffect(() => {
    setImgError(false);
  }, [item.id]);

  const onImgError = useCallback(() => {
    if (!handleThumbError()) {
      setImgError(true);
    }
  }, [handleThumbError]);

  return (
    <tr
      className="media-list-row"
      onDoubleClick={() =>
        vscode.postMessage({ type: 'openFile', path: item.path })
      }
      style={{ cursor: 'pointer', height: LIST_ROW_HEIGHT }}
    >
      {/* Thumbnail */}
      <td>
        {item.type === 'image' || item.type === 'svg' ? (
          displaySrc && !imgError ? (
            <img
              src={displaySrc}
              alt={item.name}
              className="list-thumb"
              decoding="async"
              onError={onImgError}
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
              <FileImage size={15} color="#94a3b8" style={{ opacity: 0.4 }} />
            </div>
          )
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
        <div style={{ fontWeight: 500, color: 'var(--mb-fg)' }} className="list-name-cell">
          {item.name}
        </div>
        <div style={{ fontSize: 11, opacity: 0.5, marginTop: 2 }} className="list-path-cell">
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
            type="button"
            className="btn-icon"
            onClick={() => onCopyPath(item.path)}
            title={`Copy full path (${item.path})`}
            aria-label={`Copy full path for ${item.name}`}
            style={{ width: 26, height: 26, padding: 4 }}
          >
            <Copy size={12} />
          </button>
          <button
            type="button"
            className="btn-icon"
            onClick={() =>
              vscode.postMessage({ type: 'openFile', path: item.path })
            }
            title="Open in editor"
            aria-label={`Open ${item.name} in editor`}
            style={{ width: 26, height: 26, padding: 4 }}
          >
            <ExternalLink size={12} />
          </button>
          <button
            type="button"
            className="btn-icon"
            onClick={() =>
              vscode.postMessage({ type: 'revealInOS', path: item.path })
            }
            title="Reveal in File Explorer"
            aria-label={`Reveal ${item.name} in File Explorer`}
            style={{ width: 26, height: 26, padding: 4 }}
          >
            <FolderOpen size={12} />
          </button>
          <button
            type="button"
            className="btn-icon"
            onClick={() => onOpenLightbox(item)}
            title="Open Inspector"
            aria-label={`Inspect ${item.name}`}
            style={{ width: 26, height: 26, padding: 4 }}
          >
            <Maximize2 size={12} />
          </button>
        </div>
      </td>
    </tr>
  );
});

MediaListRow.displayName = 'MediaListRow';

export const MediaList: React.FC<MediaListProps> = memo(({
  items,
  scrollContainerRef,
  scrollResetKey,
  onOpenLightbox,
}) => {
  const {
    startIndex,
    endIndex,
    visibleStartIndex,
    visibleEndIndex,
    topPad,
    bottomPad,
  } = useVirtualList(
    scrollContainerRef,
    items.length,
    LIST_ROW_HEIGHT,
    36,
    10
  );

  const copyPath = useCallback((pathStr: string) => {
    vscode.postMessage({
      type: 'copyToClipboard',
      text: pathStr,
      message: `Copied path: ${pathStr}`,
    });
  }, []);

  const effectiveResetKey = scrollResetKey ?? `${items.length}`;
  const prevResetKeyRef = useRef<string>(effectiveResetKey);
  useLayoutEffect(() => {
    if (prevResetKeyRef.current !== effectiveResetKey) {
      prevResetKeyRef.current = effectiveResetKey;
      if (scrollContainerRef.current && scrollContainerRef.current.scrollTop !== 0) {
        scrollContainerRef.current.scrollTop = 0;
      }
    }
  }, [effectiveResetKey, scrollContainerRef]);

  const visibleItems = endIndex >= startIndex ? items.slice(startIndex, endIndex + 1) : [];

  return (
    <table className="media-list-table">
      <thead>
        <tr>
          <th style={{ width: 52 }}></th>
          <th>Name</th>
          <th style={{ width: 88 }}>Type</th>
          <th style={{ width: 92 }}>Size</th>
          <th style={{ width: 136 }}>Modified</th>
          <th style={{ width: 136, textAlign: 'right' }}>Actions</th>
        </tr>
      </thead>
      <tbody>
        {topPad > 0 && (
          <tr aria-hidden="true" style={{ height: topPad }}>
            <td colSpan={6} style={{ padding: 0, border: 'none' }} />
          </tr>
        )}
        {visibleItems.map((item, idx) => {
          const globalIdx = startIndex + idx;
          return (
            <MediaListRow
              key={item.id}
              item={item}
              orderIndex={globalIdx}
              isPriority={globalIdx >= visibleStartIndex && globalIdx <= visibleEndIndex}
              onOpenLightbox={onOpenLightbox}
              onCopyPath={copyPath}
            />
          );
        })}
        {bottomPad > 0 && (
          <tr aria-hidden="true" style={{ height: bottomPad }}>
            <td colSpan={6} style={{ padding: 0, border: 'none' }} />
          </tr>
        )}
      </tbody>
    </table>
  );
});

MediaList.displayName = 'MediaList';
