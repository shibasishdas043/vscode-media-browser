import React, { memo, useEffect, useRef } from 'react';
import { Folder, FolderRoot } from 'lucide-react';
import { SubfolderInfo } from '../../types';
import {
  getFolderDisplayName,
  isFolderSameOrDescendant,
  isSameFolderPath,
} from '../utils/folderHistory';

interface SubfolderStripProps {
  rootFolder: string;
  currentFolder: string;
  subfolders: SubfolderInfo[];
  onNavigateFolder: (folderPath: string) => void;
}

export const SubfolderStrip: React.FC<SubfolderStripProps> = memo(({
  rootFolder,
  currentFolder,
  subfolders,
  onNavigateFolder,
}) => {
  const stripRef = useRef<HTMLDivElement | null>(null);
  const activeChipRef = useRef<HTMLButtonElement | null>(null);

  // Allow vertical mouse wheel to scroll the subfolder section horizontally when overflowing
  useEffect(() => {
    const el = stripRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', handleWheel);
    };
  }, [subfolders.length]);

  // Keep active subfolder chip scrolled into view when navigating
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    activeChipRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      inline: 'nearest',
      block: 'nearest',
    });
  }, [currentFolder]);

  if (!rootFolder) {
    return null;
  }

  const rootDisplayName = getFolderDisplayName(rootFolder);
  const isRootActive = isSameFolderPath(currentFolder, rootFolder);

  return (
    <div
      className="subfolder-strip-wrapper"
      role="navigation"
      aria-label="Anchored folder and subfolders"
    >
      {/* Pinned active root folder button (always visible) */}
      <button
        type="button"
        className={`subfolder-chip is-root ${isRootActive ? 'active' : ''}`}
        onClick={() => onNavigateFolder(rootFolder)}
        title={`Root folder: ${rootFolder}`}
        aria-current={isRootActive ? 'location' : undefined}
      >
        <FolderRoot size={13} />
        <span>{rootDisplayName}</span>
      </button>

      <span className="subfolder-strip-divider" aria-hidden="true" />

      {/* Horizontally scrollable subfolders inside the anchored root */}
      {subfolders.length > 0 ? (
        <div ref={stripRef} className="subfolder-strip">
          {subfolders.map((sub) => {
            const isActive = isFolderSameOrDescendant(currentFolder, sub.path);
            return (
              <button
                key={sub.path}
                ref={isActive ? activeChipRef : undefined}
                type="button"
                className={`subfolder-chip ${isActive ? 'active' : ''}`}
                onClick={() => onNavigateFolder(sub.path)}
                title={sub.path}
                aria-current={isActive ? 'location' : undefined}
              >
                <Folder size={13} />
                <span>{sub.name}</span>
                {typeof sub.mediaCount === 'number' && sub.mediaCount > 0 && (
                  <span className="subfolder-chip-count">{sub.mediaCount}</span>
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <span className="subfolder-empty-hint">No subfolders</span>
      )}
    </div>
  );
});

SubfolderStrip.displayName = 'SubfolderStrip';
