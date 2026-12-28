import React, { memo } from 'react';
import {
  Search,
  X,
  Eye
} from 'lucide-react';
import { MediaStats, MediaType, ViewLayoutMode } from '../../types';
import { ViewMenu } from './ViewMenu';

export type SortOption =
  | 'name-asc'
  | 'name-desc'
  | 'size-desc'
  | 'size-asc'
  | 'date-desc'
  | 'date-asc'
  | 'type';

interface ToolbarProps {
  search: string;
  onSearchChange: (val: string) => void;
  selectedType: MediaType | 'all';
  onSelectType: (t: MediaType | 'all') => void;
  selectedExt: string | null;
  onSelectExt: (ext: string | null) => void;
  availableExts: { ext: string; count: number }[];
  stats: MediaStats;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  viewLayout: ViewLayoutMode;
  onViewLayoutChange: (mode: ViewLayoutMode) => void;
  fitMode: 'cover' | 'contain';
  onToggleFitMode: () => void;
  checkerboard?: boolean;
  onToggleCheckerboard?: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = memo(({
  search,
  onSearchChange,
  selectedType,
  onSelectType,
  selectedExt,
  onSelectExt,
  availableExts,
  stats,
  sortBy,
  onSortChange,
  viewLayout,
  onViewLayoutChange,
  fitMode,
  onToggleFitMode,
}) => {
  const filterValue = selectedExt
    ? `ext:${selectedExt}`
    : selectedType !== 'all'
    ? `type:${selectedType}`
    : 'all';

  const handleFilterChange = (val: string) => {
    if (val === 'all') {
      onSelectType('all');
      onSelectExt(null);
    } else if (val.startsWith('type:')) {
      onSelectType(val.replace('type:', '') as MediaType);
      onSelectExt(null);
    } else if (val.startsWith('ext:')) {
      onSelectExt(val.replace('ext:', ''));
      onSelectType('all');
    }
  };

  const allTypeDefs = [
    { id: 'image' as MediaType, label: 'Images', count: stats.countsByType.image || 0 },
    { id: 'video' as MediaType, label: 'Videos', count: stats.countsByType.video || 0 },
    { id: 'audio' as MediaType, label: 'Audio', count: stats.countsByType.audio || 0 },
    { id: 'svg' as MediaType, label: 'SVGs', count: stats.countsByType.svg || 0 },
    { id: 'font' as MediaType, label: 'Fonts', count: stats.countsByType.font || 0 },
    { id: '3d' as MediaType, label: '3D Models', count: stats.countsByType['3d'] || 0 },
  ];
  const typeList = allTypeDefs.filter((t) => t.count > 0 || selectedType === t.id);
  const extOptions =
    selectedExt && !availableExts.some((e) => e.ext === selectedExt)
      ? [{ ext: selectedExt, count: 0 }, ...availableExts]
      : availableExts;

  return (
    <div className="toolbar-container" style={{ padding: '0 20px', marginTop: 12 }}>
      {/* Primary Toolbar Row */}
      <div className="toolbar-primary">
        {/* Search Box */}
        <div className="search-box">
          <Search size={13} className="search-icon" />
          <input
            type="text"
            className={`search-input ${search ? 'has-value' : ''}`}
            placeholder="Search..."
            aria-label="Search media files"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          {search && (
            <button
              type="button"
              className="search-clear"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
              title="Clear search"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <div className="toolbar-controls">
          {/* Unified Filter Dropdown */}
          <select
            className={`sort-select ${filterValue !== 'all' ? 'is-filtered' : ''}`}
            value={filterValue}
            onChange={(e) => handleFilterChange(e.target.value)}
            title="Filter media files"
            aria-label="Filter media files"
          >
            <option value="all">All Media{stats.totalCount > 0 ? ` (${stats.totalCount})` : ''}</option>
            {(typeList.length > 1 || selectedType !== 'all') && (
              <optgroup label="Categories">
                {typeList.map((t) => (
                  <option key={t.id} value={`type:${t.id}`}>
                    {t.label} ({t.count})
                  </option>
                ))}
              </optgroup>
            )}
            {(extOptions.length > 1 || selectedExt !== null) && (
              <optgroup label="Extensions">
                {extOptions.map(({ ext, count }) => (
                  <option key={ext} value={`ext:${ext}`}>
                    {ext} ({count})
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          {/* Sort Dropdown */}
          <select
            className={`sort-select ${sortBy !== 'name-asc' ? 'is-filtered' : ''}`}
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as SortOption)}
            title="Sort media files"
            aria-label="Sort media files"
          >
            <option value="name-asc">Name (A–Z)</option>
            <option value="name-desc">Name (Z–A)</option>
            <option value="size-desc">Size (Largest)</option>
            <option value="size-asc">Size (Smallest)</option>
            <option value="date-desc">Newest</option>
            <option value="date-asc">Oldest</option>
            <option value="type">Type</option>
          </select>

          {/* Image Fit Mode Toggle */}
          <button
            type="button"
            className={`toolbar-icon-btn ${fitMode === 'contain' ? 'active' : ''}`}
            onClick={onToggleFitMode}
            title={fitMode === 'contain' ? 'Fit Mode: Contain (Letterboxed)' : 'Fit Mode: Cover (Cropped)'}
            aria-label={fitMode === 'contain' ? 'Switch to cover fit mode' : 'Switch to contain fit mode'}
          >
            <Eye size={13} />
          </button>

          {/* Explorer-style View Size & Layout Dropdown */}
          <ViewMenu viewLayout={viewLayout} onChange={onViewLayoutChange} />
        </div>
      </div>
    </div>
  );
});

Toolbar.displayName = 'Toolbar';
