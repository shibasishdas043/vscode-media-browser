import React, { useState } from 'react';
import { Header } from './components/Header';
import { Toolbar } from './components/Toolbar';
import { MediaGrid } from './components/MediaGrid';
import { MediaList } from './components/MediaList';
import { EmptyState } from './components/EmptyState';
import { SubfolderDrawer } from './components/SubfolderDrawer';
import { LightboxModal } from './components/LightboxModal';
import { useMediaData } from './hooks/useMediaData';
import { useMediaFilter } from './hooks/useMediaFilter';
import { useLightbox } from './hooks/useLightbox';

export const App: React.FC = () => {
  // Layout & Visual preferences
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [gridSize, setGridSize] = useState<number>(180);
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');
  const [checkerboard, setCheckerboard] = useState<boolean>(false);
  const [recursive, setRecursive] = useState<boolean>(false);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);

  // Core Data Layer (IPC, scanning, stats)
  const {
    folder,
    folderName,
    items,
    subfolders,
    workspaceFolders,
    stats,
    svgCodes,
    rescan,
  } = useMediaData();

  // Filter & Search Engine
  const {
    search,
    setSearch,
    selectedType,
    setSelectedType,
    selectedExt,
    setSelectedExt,
    sortBy,
    setSortBy,
    availableExts,
    filteredItems,
    hasFilterOrSearch,
    clearFilters,
  } = useMediaFilter(items);

  // Lightbox & Navigation Controller
  const {
    lightboxItem,
    currentIndex,
    openItem,
    close: closeLightbox,
    handleNext,
    handlePrev,
  } = useLightbox(filteredItems);

  const handleToggleRecursive = () => {
    const nextVal = !recursive;
    setRecursive(nextVal);
    rescan(folder, nextVal);
  };

  const handleRefresh = () => {
    rescan(folder, recursive);
  };

  return (
    <div className="app-container">
      {/* Subfolder Navigation Drawer */}
      <SubfolderDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        currentFolder={folder}
        subfolders={subfolders}
        workspaceFolders={workspaceFolders}
        recursive={recursive}
      />

      {/* Header with Breadcrumb Path */}
      <Header
        folder={folder}
        folderName={folderName}
        totalCount={stats.totalCount}
        formattedTotalSize={stats.formattedTotalSize}
        recursive={recursive}
        onToggleRecursive={handleToggleRecursive}
        onRefresh={handleRefresh}
        onToggleDrawer={() => setDrawerOpen(!drawerOpen)}
        drawerOpen={drawerOpen}
      />

      {/* Control Toolbar */}
      <Toolbar
        search={search}
        onSearchChange={setSearch}
        selectedType={selectedType}
        onSelectType={setSelectedType}
        selectedExt={selectedExt}
        onSelectExt={setSelectedExt}
        availableExts={availableExts}
        stats={stats}
        sortBy={sortBy}
        onSortChange={setSortBy}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        gridSize={gridSize}
        onGridSizeChange={setGridSize}
        fitMode={fitMode}
        onToggleFitMode={() => setFitMode((m) => (m === 'cover' ? 'contain' : 'cover'))}
        checkerboard={checkerboard}
        onToggleCheckerboard={() => setCheckerboard((c) => !c)}
      />

      {/* Media Content Display */}
      <main className="media-content">
        {filteredItems.length === 0 ? (
          <EmptyState
            hasFilterOrSearch={hasFilterOrSearch}
            onClearFilters={clearFilters}
            recursive={recursive}
            onToggleRecursive={handleToggleRecursive}
          />
        ) : viewMode === 'grid' ? (
          <MediaGrid
            items={filteredItems}
            gridSize={gridSize}
            checkerboard={checkerboard}
            fitMode={fitMode}
            onOpenLightbox={openItem}
          />
        ) : (
          <MediaList
            items={filteredItems}
            onOpenLightbox={openItem}
          />
        )}
      </main>

      {/* Fullscreen Lightbox & Inspector */}
      {lightboxItem && (
        <LightboxModal
          item={lightboxItem}
          currentIndex={currentIndex}
          totalItems={filteredItems.length}
          onClose={closeLightbox}
          onNext={handleNext}
          onPrev={handlePrev}
          svgCode={svgCodes[lightboxItem.path]}
        />
      )}
    </div>
  );
};
