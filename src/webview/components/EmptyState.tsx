import React from 'react';
import { FileQuestion, Layers, Folder, RotateCcw } from 'lucide-react';
import { vscode } from '../vscode';

interface EmptyStateProps {
  hasFilterOrSearch: boolean;
  onClearFilters: () => void;
  recursive: boolean;
  onToggleRecursive: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  hasFilterOrSearch,
  onClearFilters,
  recursive,
  onToggleRecursive,
}) => {
  return (
    <div className="empty-state">
      <FileQuestion className="empty-icon" />
      {hasFilterOrSearch ? (
        <>
          <div className="empty-title">No Media Matches Your Filter</div>
          <div className="empty-desc">
            No media files in this folder match your current search query or filter tags.
          </div>
          <button className="btn btn-secondary" onClick={onClearFilters}>
            <RotateCcw size={14} />
            <span>Reset Search & Filters</span>
          </button>
        </>
      ) : (
        <>
          <div className="empty-title">No Media Files in This Folder</div>
          <div className="empty-desc">
            {recursive
              ? 'No supported images, videos, audio, SVGs, or fonts were found here or in any subfolders.'
              : 'No supported media files were found in this direct directory. You can enable Subfolder search or browse another folder.'}
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 8 }}>
            {!recursive && (
              <button className="btn btn-primary" onClick={onToggleRecursive}>
                <Layers size={14} />
                <span>Search Subfolders (Recursive)</span>
              </button>
            )}
            <button
              className="btn btn-secondary"
              onClick={() => vscode.postMessage({ type: 'selectFolder' })}
            >
              <Folder size={14} />
              <span>Choose Another Folder</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
};

