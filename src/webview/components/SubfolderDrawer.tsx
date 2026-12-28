import React, { memo } from 'react';
import { X, Folder, ArrowUpLeft, HardDrive } from 'lucide-react';
import { SubfolderInfo } from '../../types';
import { vscode } from '../vscode';
import { isSameFolderPath } from '../utils/folderHistory';

interface SubfolderDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentFolder: string;
  subfolders: SubfolderInfo[];
  workspaceFolders: { name: string; path: string }[];
  recursive: boolean;
}

/**
 * Computes the parent folder path cleanly across Windows (preserving trailing '\' on drive roots like D:\),
 * UNC share roots (\\server\share), and POSIX paths (returning '/' for top-level folders, or null at root).
 */
export function getParentFolder(folderPath: string): string | null {
  if (!folderPath) return null;

  // Preserve root detection before stripping trailing separators
  if (folderPath === '/' || /^[A-Za-z]:[\\/]?$/.test(folderPath)) {
    return null;
  }

  const trimmed = folderPath.replace(/[\\/]+$/, '');
  if (!trimmed || /^[A-Za-z]:$/.test(trimmed)) {
    return null;
  }

  // Stop at UNC share root (\\server\share)
  if (/^\\\\[^\\]+\\[^\\]+$/.test(trimmed) || /^\/\/[^/]+\/[^/]+$/.test(trimmed)) {
    return null;
  }

  const sepIdx = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  if (sepIdx === -1) {
    return null;
  }

  if (sepIdx === 0) {
    return '/';
  }

  let parent = trimmed.slice(0, sepIdx);
  if (/^[A-Za-z]:$/.test(parent)) {
    parent += '\\';
  }
  return parent;
}

export const SubfolderDrawer: React.FC<SubfolderDrawerProps> = memo(({
  isOpen,
  onClose,
  currentFolder,
  subfolders,
  workspaceFolders,
  recursive,
}) => {
  if (!isOpen) return null;

  const parentFolder = getParentFolder(currentFolder);

  const navigateTo = (targetPath: string) => {
    vscode.postMessage({
      type: 'scanFolder',
      folderPath: targetPath,
      recursive,
      navigationMode: 'root',
    });
  };

  const navigateParent = () => {
    if (parentFolder) {
      navigateTo(parentFolder);
    }
  };

  return (
    <div className="subfolder-drawer">
      <div className="drawer-header">
        <span style={{ fontWeight: 600, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Folder size={16} color="var(--mb-accent)" />
          Quick Navigation
        </span>
        <button
          type="button"
          className="btn-icon"
          onClick={onClose}
          style={{ width: 26, height: 26 }}
          aria-label="Close Quick Navigation drawer"
        >
          <X size={14} />
        </button>
      </div>

      <div className="drawer-list">
        {/* Parent Directory */}
        <div
          className="drawer-folder-item"
          onClick={parentFolder ? navigateParent : undefined}
          style={{
            opacity: parentFolder ? 1 : 0.4,
            cursor: parentFolder ? 'pointer' : 'default',
          }}
          title={parentFolder ? `Go up to ${parentFolder}` : 'Already at filesystem root'}
        >
          <ArrowUpLeft size={15} style={{ opacity: 0.7 }} />
          <span>.. (Go Up)</span>
        </div>

        {/* Workspace Root Folders */}
        {workspaceFolders.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <div
              style={{
                fontSize: 10,
                fontWeight: 600,
                textTransform: 'uppercase',
                opacity: 0.5,
                padding: '4px 8px',
              }}
            >
              Workspace Roots
            </div>
            {workspaceFolders.map((wf) => {
              const isActiveRoot = isSameFolderPath(wf.path, currentFolder);
              return (
                <div
                  key={wf.path}
                  className="drawer-folder-item"
                  onClick={() => navigateTo(wf.path)}
                  style={{
                    fontWeight: isActiveRoot ? 600 : 400,
                    color: isActiveRoot ? 'var(--mb-accent)' : undefined,
                  }}
                >
                  <HardDrive size={14} style={{ opacity: 0.7 }} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {wf.name}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* Subfolders in Current Folder */}
        <div style={{ marginTop: 12 }}>
          <div
            style={{
              fontSize: 10,
              fontWeight: 600,
              textTransform: 'uppercase',
              opacity: 0.5,
              padding: '4px 8px',
            }}
          >
            Subfolders ({subfolders.length})
          </div>

          {subfolders.length === 0 ? (
            <div style={{ padding: '8px 10px', fontSize: 11, opacity: 0.5 }}>
              No subfolders in this directory
            </div>
          ) : (
            subfolders.map((sub) => (
              <div
                key={sub.path}
                className="drawer-folder-item"
                onClick={() => navigateTo(sub.path)}
              >
                <Folder size={14} style={{ opacity: 0.7 }} />
                <span
                  style={{
                    flex: 1,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {sub.name}
                </span>
                {sub.mediaCount !== undefined && sub.mediaCount > 0 && (
                  <span className="pill-count" style={{ fontSize: 9 }}>
                    {sub.mediaCount}
                  </span>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
});

SubfolderDrawer.displayName = 'SubfolderDrawer';
