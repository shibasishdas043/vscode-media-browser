import React from 'react';
import { X, Folder, ArrowUpLeft, HardDrive } from 'lucide-react';
import { SubfolderInfo } from '../../types';
import { vscode } from '../vscode';

interface SubfolderDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentFolder: string;
  subfolders: SubfolderInfo[];
  workspaceFolders: { name: string; path: string }[];
  recursive: boolean;
}

export const SubfolderDrawer: React.FC<SubfolderDrawerProps> = ({
  isOpen,
  onClose,
  currentFolder,
  subfolders,
  workspaceFolders,
  recursive,
}) => {
  if (!isOpen) return null;

  const navigateTo = (targetPath: string) => {
    vscode.postMessage({
      type: 'scanFolder',
      folderPath: targetPath,
      recursive,
    });
  };

  const navigateParent = () => {
    const parent = currentFolder.replace(/[\\/][^\\/]+[\\/]?$/, '');
    if (parent && parent !== currentFolder) {
      navigateTo(parent);
    }
  };

  return (
    <div className="subfolder-drawer">
      <div className="drawer-header">
        <span style={{ fontWeight: 600, fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
          <Folder size={16} color="var(--mb-accent)" />
          Quick Navigation
        </span>
        <button className="btn-icon" onClick={onClose} style={{ width: 26, height: 26 }}>
          <X size={14} />
        </button>
      </div>

      <div className="drawer-list">
        {/* Parent Directory */}
        <div className="drawer-folder-item" onClick={navigateParent}>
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
            {workspaceFolders.map((wf) => (
              <div
                key={wf.path}
                className="drawer-folder-item"
                onClick={() => navigateTo(wf.path)}
                style={{
                  fontWeight: wf.path === currentFolder ? 600 : 400,
                  color: wf.path === currentFolder ? 'var(--mb-accent)' : undefined,
                }}
              >
                <HardDrive size={14} style={{ opacity: 0.7 }} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {wf.name}
                </span>
              </div>
            ))}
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
};

