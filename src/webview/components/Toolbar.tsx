import React from 'react';
import {
  Search,
  X,
  LayoutGrid,
  List,
  Eye,
  Grid
} from 'lucide-react';
import { MediaStats, MediaType } from '../../types';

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
  viewMode: 'grid' | 'list';
  onViewModeChange: (mode: 'grid' | 'list') => void;
  gridSize: number;
  onGridSizeChange: (size: number) => void;
  fitMode: 'cover' | 'contain';
  onToggleFitMode: () => void;
  checkerboard: boolean;
  onToggleCheckerboard: () => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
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
  viewMode,
  onViewModeChange,
  gridSize,
  onGridSizeChange,
  fitMode,
  onToggleFitMode,
  checkerboard,
  onToggleCheckerboard,
}) => {
  return (
    <div className="toolbar-container" style={{ padding: '0 20px', marginTop: 12 }}>
      {/* Primary Toolbar Row */}
      <div className="toolbar-primary">
        {/* Search Box */}
        <div className="search-box">
          <Search size={15} className="search-icon" />
          <input
            type="text"
            className="search-input"
            placeholder="Search media by filename..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
          {search && (
            <button className="search-clear" onClick={() => onSearchChange('')}>
              <X size={14} />
            </button>
          )}
        </div>

        <div className="toolbar-controls">
          {/* Dedicated Media Type Filter Dropdown */}
          <select
            className="sort-select"
            value={selectedType}
            onChange={(e) => {
              onSelectType(e.target.value as MediaType | 'all');
              onSelectExt(null);
            }}
            title="Filter by media type"
          >
            <option value="all">Type: All Media ({stats.totalCount})</option>
            <option value="image">Type: Images ({stats.countsByType.image || 0})</option>
            <option value="video">Type: Videos ({stats.countsByType.video || 0})</option>
            <option value="audio">Type: Audio ({stats.countsByType.audio || 0})</option>
            <option value="svg">Type: SVGs ({stats.countsByType.svg || 0})</option>
            <option value="font">Type: Fonts ({stats.countsByType.font || 0})</option>
            <option value="3d">Type: 3D Models ({stats.countsByType['3d'] || 0})</option>
          </select>

          {/* Extension Filter Dropdown (visible when files have multiple extensions) */}
          {availableExts.length > 1 && (
            <select
              className="sort-select"
              value={selectedExt || 'all'}
              onChange={(e) => onSelectExt(e.target.value === 'all' ? null : e.target.value)}
              title="Filter by specific file extension"
            >
              <option value="all">Ext: All Extensions</option>
              {availableExts.map(({ ext, count }) => (
                <option key={ext} value={ext}>
                  {ext} ({count})
                </option>
              ))}
            </select>
          )}

          {/* Sort Dropdown */}
          <select
            className="sort-select"
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as SortOption)}
            title="Sort media files"
          >
            <option value="name-asc">Sort: Name (A to Z)</option>
            <option value="name-desc">Sort: Name (Z to A)</option>
            <option value="size-desc">Sort: Size (Largest)</option>
            <option value="size-asc">Sort: Size (Smallest)</option>
            <option value="date-desc">Sort: Date (Newest)</option>
            <option value="date-asc">Sort: Date (Oldest)</option>
            <option value="type">Sort: Media Type</option>
          </select>

          {/* Grid Size Slider */}
          {viewMode === 'grid' && (
            <div className="slider-container" title="Adjust thumbnail card size">
              <Grid size={13} />
              <input
                type="range"
                min={130}
                max={320}
                step={10}
                value={gridSize}
                onChange={(e) => onGridSizeChange(Number(e.target.value))}
              />
            </div>
          )}

          {/* Checkerboard Background Toggle */}
          <button
            className={`btn-icon ${checkerboard ? 'active' : ''}`}
            onClick={onToggleCheckerboard}
            title={checkerboard ? 'Transparency grid ON' : 'Transparency grid OFF'}
          >
            <Grid size={14} />
          </button>

          {/* Image Fit Mode Toggle */}
          <button
            className={`btn-icon ${fitMode === 'contain' ? 'active' : ''}`}
            onClick={onToggleFitMode}
            title={fitMode === 'contain' ? 'Fit Mode: Contain (Letterboxed)' : 'Fit Mode: Cover (Cropped)'}
          >
            <Eye size={14} />
          </button>

          {/* Layout Toggle: Grid / List */}
          <div style={{ display: 'flex', gap: 2, background: 'var(--mb-card-bg)', borderRadius: 'var(--mb-radius-md)', padding: 2 }}>
            <button
              className={`btn-icon ${viewMode === 'grid' ? 'active' : ''}`}
              onClick={() => onViewModeChange('grid')}
              title="Grid View"
              style={{ width: 28, height: 28 }}
            >
              <LayoutGrid size={14} />
            </button>
            <button
              className={`btn-icon ${viewMode === 'list' ? 'active' : ''}`}
              onClick={() => onViewModeChange('list')}
              title="List View"
              style={{ width: 28, height: 28 }}
            >
              <List size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
