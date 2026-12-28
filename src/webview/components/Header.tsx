import React, { memo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Folder,
  FolderOpen,
  FolderTree,
  Layers,
  RefreshCw,
  ChevronRight,
  HardDrive
} from 'lucide-react';
import { vscode } from '../vscode';

interface HeaderProps {
  folder: string;
  folderName: string;
  totalCount: number;
  formattedTotalSize: string;
  recursive: boolean;
  onToggleRecursive: () => void;
  onRefresh: () => void;
  onToggleDrawer: () => void;
  drawerOpen: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
  backFolderName: string;
  forwardFolderName: string;
  onGoBack: () => void;
  onGoForward: () => void;
}

export const Header: React.FC<HeaderProps> = memo(({
  folder,
  folderName,
  totalCount,
  formattedTotalSize,
  recursive,
  onToggleRecursive,
  onRefresh,
  onToggleDrawer,
  drawerOpen,
  canGoBack,
  canGoForward,
  backFolderName,
  forwardFolderName,
  onGoBack,
  onGoForward,
}) => {
  // Split path for breadcrumbs (handling Windows drives, UNC shares, and POSIX root)
  const normalized = folder.replace(/\\/g, '/');
  const isUnc = folder.startsWith('\\\\') || /^\/\/[^/]+\/[^/]+/.test(folder);
  const isWindowsDrive = /^[A-Za-z]:/.test(folder);
  const rawSegments = normalized.split('/').filter(Boolean);
  const segments = isUnc && rawSegments.length >= 2
    ? [`${rawSegments[0]}/${rawSegments[1]}`, ...rawSegments.slice(2)]
    : rawSegments;

  const handleBreadcrumbClick = (index: number) => {
    const slice = segments.slice(0, index + 1);
    let targetPath = '';

    if (isUnc) {
      targetPath = '\\\\' + slice.join('\\').replace(/\//g, '\\');
    } else if (isWindowsDrive && slice[0]?.endsWith(':')) {
      targetPath = slice.join('\\');
      if (slice.length === 1) targetPath += '\\';
    } else {
      targetPath = slice.length > 0 ? '/' + slice.join('/') : '/';
    }

    vscode.postMessage({
      type: 'scanFolder',
      folderPath: targetPath,
      recursive,
      navigationMode: 'root',
    });
  };

  return (
    <header className="app-header">
      <div className="header-top">
        <div className="folder-title-row">
          <button
            type="button"
            className={`btn-icon ${drawerOpen ? 'active' : ''}`}
            onClick={onToggleDrawer}
            title="Toggle Subfolder Navigation Tree"
            aria-label="Toggle subfolder navigation tree"
            aria-expanded={drawerOpen}
          >
            <FolderTree size={16} />
          </button>

          <div className="history-nav-group" role="group" aria-label="Folder navigation history">
            <button
              type="button"
              className="btn-icon history-nav-btn"
              onClick={onGoBack}
              disabled={!canGoBack}
              title={canGoBack && backFolderName ? `Back to ${backFolderName} (Alt+Left)` : 'Back (Alt+Left)'}
              aria-label={canGoBack && backFolderName ? `Back to ${backFolderName}` : 'Back'}
            >
              <ArrowLeft size={15} />
            </button>
            <button
              type="button"
              className="btn-icon history-nav-btn"
              onClick={onGoForward}
              disabled={!canGoForward}
              title={canGoForward && forwardFolderName ? `Forward to ${forwardFolderName} (Alt+Right)` : 'Forward (Alt+Right)'}
              aria-label={canGoForward && forwardFolderName ? `Forward to ${forwardFolderName}` : 'Forward'}
            >
              <ArrowRight size={15} />
            </button>
          </div>

          <div className="folder-icon-badge">
            <FolderOpen size={18} />
          </div>

          <div className="breadcrumbs">
            {segments.length === 0 && normalized === '/' ? (
              <span
                className="breadcrumb-item active"
                onClick={() => handleBreadcrumbClick(0)}
                title="/"
              >
                <HardDrive size={13} style={{ marginRight: 2 }} />
                /
              </span>
            ) : (
              segments.map((seg, idx) => {
                const isLast = idx === segments.length - 1;
                return (
                  <React.Fragment key={idx}>
                    {idx > 0 && <ChevronRight size={12} style={{ opacity: 0.4 }} />}
                    <span
                      className={`breadcrumb-item ${isLast ? 'active' : ''}`}
                      onClick={() => handleBreadcrumbClick(idx)}
                      title={seg}
                    >
                      {idx === 0 && (isWindowsDrive || isUnc || folder.startsWith('/')) ? (
                        <HardDrive size={13} style={{ marginRight: 2 }} />
                      ) : null}
                      {seg}
                    </span>
                  </React.Fragment>
                );
              })
            )}
          </div>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className={`btn btn-secondary ${recursive ? 'active' : ''}`}
            onClick={onToggleRecursive}
            title={recursive ? 'Recursion enabled (searching subfolders)' : 'Only current folder'}
            style={{
              borderColor: recursive ? 'rgba(255, 255, 255, 0.25)' : undefined,
              color: recursive ? '#ffffff' : undefined,
              background: recursive ? 'rgba(255, 255, 255, 0.1)' : undefined,
            }}
          >
            <Layers size={14} />
            <span>Subfolders: {recursive ? 'ON' : 'OFF'}</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => vscode.postMessage({ type: 'selectFolder' })}
            title="Select another folder on disk"
          >
            <Folder size={14} />
            <span>Choose Folder</span>
          </button>

          <button
            type="button"
            className="btn-icon"
            onClick={onRefresh}
            title="Refresh folder media"
            aria-label="Refresh folder media"
          >
            <RefreshCw size={15} />
          </button>
        </div>
      </div>
    </header>
  );
});

Header.displayName = 'Header';

