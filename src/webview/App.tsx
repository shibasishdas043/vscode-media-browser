import React, { useState, useRef, useCallback, useEffect, useLayoutEffect } from 'react';
import { Header } from './components/Header';
import { Toolbar, SortOption } from './components/Toolbar';
import { MediaGrid } from './components/MediaGrid';
import { MediaList } from './components/MediaList';
import { EmptyState } from './components/EmptyState';
import { SubfolderDrawer } from './components/SubfolderDrawer';
import { SubfolderStrip } from './components/SubfolderStrip';
import { LightboxModal } from './components/LightboxModal';
import { useMediaData } from './hooks/useMediaData';
import { useMediaFilter } from './hooks/useMediaFilter';
import { useLightbox } from './hooks/useLightbox';
import { vscode } from './vscode';
import { isSameFolderPath } from './utils/folderHistory';
import { ViewLayoutMode } from '../types';

interface PersistedUiState {
  viewLayout?: ViewLayoutMode;
  viewMode?: 'grid' | 'list';
  sortBy?: SortOption;
  fitMode?: 'cover' | 'contain';
  checkerboard?: boolean;
  recursive?: boolean;
  drawerOpen?: boolean;
}

const VALID_SORT_OPTIONS = new Set<SortOption>([
  'name-asc',
  'name-desc',
  'size-desc',
  'size-asc',
  'date-desc',
  'date-asc',
  'type',
]);

function resolveInitialLayout(state: PersistedUiState): ViewLayoutMode {
  if (state.viewLayout) return state.viewLayout;
  if (state.viewMode === 'list') return 'details';
  return 'medium';
}

function mapThumbnailSizeToLayout(size: number | undefined): ViewLayoutMode | null {
  if (typeof size !== 'number' || !Number.isFinite(size)) return null;
  if (size >= 250) return 'extra-large';
  if (size >= 200) return 'large';
  if (size <= 140) return 'small';
  return 'medium';
}

function resolveInitialSort(state: PersistedUiState): SortOption {
  if (state.sortBy && VALID_SORT_OPTIONS.has(state.sortBy)) {
    return state.sortBy;
  }
  return 'name-asc';
}

export const App: React.FC = () => {
  const initialUiState = useRef<PersistedUiState>(vscode.getState() || {}).current;
  const hasPersistedLayoutRef = useRef<boolean>(
    Boolean(initialUiState.viewLayout || initialUiState.viewMode)
  );
  const hasPersistedRecursiveRef = useRef<boolean>(
    typeof initialUiState.recursive === 'boolean'
  );
  const appliedInitialConfigRef = useRef<boolean>(false);

  // Layout & Visual preferences
  const [viewLayout, setViewLayout] = useState<ViewLayoutMode>(() =>
    resolveInitialLayout(initialUiState)
  );
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>(initialUiState.fitMode || 'cover');
  const [checkerboard, setCheckerboard] = useState<boolean>(Boolean(initialUiState.checkerboard));
  const [recursive, setRecursive] = useState<boolean>(Boolean(initialUiState.recursive));
  const [drawerOpen, setDrawerOpen] = useState<boolean>(Boolean(initialUiState.drawerOpen));

  // Core Data Layer (IPC, scanning, stats)
  const {
    folder,
    folderName,
    items,
    subfolders,
    anchorRootFolder,
    anchorSubfolders,
    workspaceFolders,
    stats,
    svgCodes,
    loading,
    scanProgressCount,
    initialConfig,
    syncedRecursive,
    rescan,
    canGoBack,
    canGoForward,
    backFolderName,
    forwardFolderName,
    goBack,
    goForward,
  } = useMediaData();

  // Sync VS Code settings once on initial load when user has no persisted webview preference
  useEffect(() => {
    if (appliedInitialConfigRef.current || !initialConfig) return;
    appliedInitialConfigRef.current = true;

    if (!hasPersistedLayoutRef.current) {
      if (initialConfig.defaultView === 'list') {
        setViewLayout('details');
      } else {
        const mapped = mapThumbnailSizeToLayout(initialConfig.defaultThumbnailSize);
        if (mapped) setViewLayout(mapped);
      }
    }
    if (!hasPersistedRecursiveRef.current && typeof syncedRecursive === 'boolean') {
      setRecursive(syncedRecursive);
    }
  }, [initialConfig, syncedRecursive]);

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
    deferredSearch,
  } = useMediaFilter(items, resolveInitialSort(initialUiState));

  useEffect(() => {
    vscode.setState({
      viewLayout,
      sortBy,
      fitMode,
      checkerboard,
      recursive,
      drawerOpen,
    });
  }, [viewLayout, sortBy, fitMode, checkerboard, recursive, drawerOpen]);

  // Clear search and active filter whenever folder changes
  const prevFolderRef = useRef<string>('');
  useEffect(() => {
    if (folder && prevFolderRef.current && !isSameFolderPath(prevFolderRef.current, folder)) {
      clearFilters();
    }
    if (folder) {
      prevFolderRef.current = folder;
    }
  }, [folder, clearFilters]);

  // Lightbox & Navigation Controller
  const {
    lightboxItem,
    currentIndex,
    prevItem,
    nextItem,
    openItem,
    close: closeLightbox,
    handleNext,
    handlePrev,
  } = useLightbox(filteredItems);

  const scrollContainerRef = useRef<HTMLElement | null>(null);
  const gridWrapperRef = useRef<HTMLDivElement | null>(null);

  // Disable hover hit-testing while actively scrolling across all view layouts (zero React re-renders)
  useEffect(() => {
    const scroller = scrollContainerRef.current;
    if (!scroller) return;

    let fallbackTimer: number | null = null;
    const supportsScrollEnd = 'onscrollend' in window;

    const markScrolling = () => {
      if (scroller.classList.contains('is-lightbox-open')) return;
      scroller.classList.add('is-scrolling');
      // Always schedule a safety fallback even when `scrollend` is supported, because
      // synthetic/clamped scroll events in Chromium/Electron do not always emit `scrollend`.
      if (fallbackTimer) clearTimeout(fallbackTimer);
      fallbackTimer = window.setTimeout(() => {
        fallbackTimer = null;
        scroller.classList.remove('is-scrolling');
      }, 120);
    };

    const markScrollEnded = () => {
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      scroller.classList.remove('is-scrolling');
    };

    scroller.addEventListener('scroll', markScrolling, { passive: true });
    if (supportsScrollEnd) {
      scroller.addEventListener('scrollend', markScrollEnded, { passive: true });
    }

    return () => {
      if (fallbackTimer) clearTimeout(fallbackTimer);
      scroller.classList.remove('is-scrolling');
      scroller.removeEventListener('scroll', markScrolling);
      if (supportsScrollEnd) {
        scroller.removeEventListener('scrollend', markScrollEnded);
      }
    };
  }, []);

  // Ensure card clicks are never left disabled across lightbox open/close transitions
  useLayoutEffect(() => {
    scrollContainerRef.current?.classList.remove('is-scrolling');
  }, [lightboxItem]);

  const handleToggleRecursive = useCallback(() => {
    const nextVal = !recursive;
    hasPersistedRecursiveRef.current = true;
    setRecursive(nextVal);
    rescan(folder, nextVal);
  }, [recursive, folder, rescan]);

  const handleRefresh = useCallback(() => {
    rescan(folder, recursive);
  }, [folder, recursive, rescan]);

  const handleToggleDrawer = useCallback(() => {
    setDrawerOpen((prev) => !prev);
  }, []);

  const handleCloseDrawer = useCallback(() => {
    setDrawerOpen(false);
  }, []);

  const handleToggleFitMode = useCallback(() => {
    setFitMode((m) => (m === 'cover' ? 'contain' : 'cover'));
  }, []);

  const handleToggleCheckerboard = useCallback(() => {
    setCheckerboard((c) => !c);
  }, []);

  const handleGoBack = useCallback(() => {
    goBack(recursive);
  }, [goBack, recursive]);

  const handleGoForward = useCallback(() => {
    goForward(recursive);
  }, [goForward, recursive]);

  const handleNavigateSubfolder = useCallback(
    (targetPath: string) => {
      rescan(targetPath, recursive);
    },
    [rescan, recursive]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (lightboxItem) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        if (e.key === 'ArrowLeft' && canGoBack) {
          e.preventDefault();
          handleGoBack();
        } else if (e.key === 'ArrowRight' && canGoForward) {
          e.preventDefault();
          handleGoForward();
        }
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (lightboxItem) return;
      if (e.button === 3 && canGoBack) {
        e.preventDefault();
        handleGoBack();
      } else if (e.button === 4 && canGoForward) {
        e.preventDefault();
        handleGoForward();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [lightboxItem, canGoBack, canGoForward, handleGoBack, handleGoForward]);

  const scrollResetKey = `${folder}|${deferredSearch}|${selectedType}|${selectedExt ?? ''}|${sortBy}|${viewLayout}`;

  return (
    <div className="app-container">
      {/* Subfolder Navigation Drawer */}
      <SubfolderDrawer
        isOpen={drawerOpen}
        onClose={handleCloseDrawer}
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
        onToggleDrawer={handleToggleDrawer}
        drawerOpen={drawerOpen}
        canGoBack={canGoBack}
        canGoForward={canGoForward}
        backFolderName={backFolderName}
        forwardFolderName={forwardFolderName}
        onGoBack={handleGoBack}
        onGoForward={handleGoForward}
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
        viewLayout={viewLayout}
        onViewLayoutChange={setViewLayout}
        fitMode={fitMode}
        onToggleFitMode={handleToggleFitMode}
        checkerboard={checkerboard}
        onToggleCheckerboard={handleToggleCheckerboard}
      />

      {/* Horizontal Scrollable Anchored Subfolder Switcher */}
      <SubfolderStrip
        rootFolder={anchorRootFolder}
        currentFolder={folder}
        subfolders={anchorSubfolders}
        onNavigateFolder={handleNavigateSubfolder}
      />

      {/* Media Content Display (Bounded Scrollport) */}
      <main
        ref={scrollContainerRef}
        className={`media-content ${lightboxItem ? 'is-lightbox-open' : ''}`}
      >
        {loading ? (
          <div className="empty-state">
            <div className="empty-title">
              {scanProgressCount > 0
                ? `Scanning folder for media... (${scanProgressCount.toLocaleString()} found)`
                : 'Scanning folder for media...'}
            </div>
          </div>
        ) : filteredItems.length === 0 ? (
          <EmptyState
            hasFilterOrSearch={hasFilterOrSearch}
            onClearFilters={clearFilters}
            recursive={recursive}
            onToggleRecursive={handleToggleRecursive}
          />
        ) : viewLayout !== 'details' ? (
          <MediaGrid
            items={filteredItems}
            viewLayout={viewLayout}
            checkerboard={checkerboard}
            fitMode={fitMode}
            scrollContainerRef={scrollContainerRef}
            gridRef={gridWrapperRef}
            scrollResetKey={scrollResetKey}
            onOpenLightbox={openItem}
          />
        ) : (
          <MediaList
            items={filteredItems}
            scrollContainerRef={scrollContainerRef}
            scrollResetKey={scrollResetKey}
            onOpenLightbox={openItem}
          />
        )}
      </main>

      {/* Fullscreen Lightbox & Inspector */}
      {lightboxItem && (
        <LightboxModal
          item={lightboxItem}
          prevItem={prevItem}
          nextItem={nextItem}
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
