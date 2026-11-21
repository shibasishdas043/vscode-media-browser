import React from 'react';
import {
  Search,
  X,
  LayoutGrid,
  List,
  Sparkles,
  SlidersHorizontal,
  Image as ImageIcon,
  Video,
  Music,
  Code,
  Type as TypeIcon,
  Box,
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
  const filterTabs: { type: MediaType | 'all'; label: string; icon: React.ReactNode; count: number }[] = [
    { type: 'all', label: 'All Media', icon: <Sparkles size={13} />, count: stats.totalCount },
    { type: 'image', label: 'Images', icon: <ImageIcon size={13} />, count: stats.countsByType.image || 0 },
    { type: 'video', label: 'Videos', icon: <Video size={13} />, count: stats.countsByType.video || 0 },
    { type: 'audio', label: 'Audio', icon: <Music size={13} />, count: stats.countsByType.audio || 0 },
    { type: 'svg', label: 'SVGs', icon: <Code size={13} />, count: stats.countsByType.svg || 0 },
    { type: 'font', label: 'Fonts', icon: <TypeIcon size={13} />, count: stats.countsByType.font || 0 },
    { type: '3d', label: '3D Models', icon: <Box size={13} />, count: stats.countsByType['3d'] || 0 },
  ];

  return (
    <div className="toolbar-container" style={{ padding: '0 20px', marginTop: 12 }}>
      {/* Primary Row: Search & View Options */}
      <div className="toolbar-primary">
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
          {/* Sort Dropdown */}
          <select
            className="sort-select"
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as SortOption)}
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

      {/* Secondary Row: Media Type Filter Tabs */}
      <div className="filter-tabs">
        {filterTabs.map((tab) => {
          // If count is 0 and not 'all', still show or hide? Showing all gives a clean consistent UI
          const isActive = selectedType === tab.type;
          return (
            <button
              key={tab.type}
              className={`filter-pill ${isActive ? 'active' : ''}`}
              onClick={() => {
                onSelectType(tab.type);
                onSelectExt(null); // reset ext filter when switching type
              }}
            >
              {tab.icon}
              <span>{tab.label}</span>
              <span className="pill-count">{tab.count}</span>
            </button>
          );
        })}
      </div>

      {/* Extension chips (if any) */}
      {availableExts.length > 1 && (
        <div className="extension-chips">
          <span style={{ fontSize: 11, opacity: 0.5, marginRight: 4 }}>Extensions:</span>
          {availableExts.map(({ ext, count }) => {
            const isSelected = selectedExt === ext;
            return (
              <button
                key={ext}
                className={`ext-chip ${isSelected ? 'active' : ''}`}
                onClick={() => onSelectExt(isSelected ? null : ext)}
              >
                {ext} <span style={{ opacity: 0.6, fontSize: 10 }}>({count})</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

