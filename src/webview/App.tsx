import React, { useState, useEffect, useMemo } from 'react';
import {
  ExtensionToWebviewMessage,
  MediaItem,
  MediaStats,
  MediaType,
  SubfolderInfo
} from '../types';
import { vscode } from './vscode';
import { Header } from './components/Header';
import { Toolbar, SortOption } from './components/Toolbar';
import { MediaGrid } from './components/MediaGrid';
import { MediaList } from './components/MediaList';
import { EmptyState } from './components/EmptyState';
import { SubfolderDrawer } from './components/SubfolderDrawer';
import { LightboxModal } from './components/LightboxModal';

const initialStats: MediaStats = {
  totalCount: 0,
  totalSize: 0,
  formattedTotalSize: '0 B',
  countsByType: {
    image: 0,
    video: 0,
    audio: 0,
    svg: 0,
    font: 0,
    '3d': 0,
    other: 0,
  },
};

export const App: React.FC = () => {
  const [folder, setFolder] = useState<string>('');
  const [folderName, setFolderName] = useState<string>('');
  const [items, setItems] = useState<MediaItem[]>([]);
  const [subfolders, setSubfolders] = useState<SubfolderInfo[]>([]);
  const [workspaceFolders, setWorkspaceFolders] = useState<{ name: string; path: string }[]>([]);
  const [stats, setStats] = useState<MediaStats>(initialStats);
  const [loading, setLoading] = useState<boolean>(true);

  // Filters & Controls
  const [search, setSearch] = useState<string>('');
  const [selectedType, setSelectedType] = useState<MediaType | 'all'>('all');
  const [selectedExt, setSelectedExt] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('name-asc');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [gridSize, setGridSize] = useState<number>(180);
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');
  const [checkerboard, setCheckerboard] = useState<boolean>(false);
  const [recursive, setRecursive] = useState<boolean>(false);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(false);

  // Lightbox
  const [lightboxItem, setLightboxItem] = useState<MediaItem | null>(null);
  const [svgCodes, setSvgCodes] = useState<Record<string, string>>({});

  // Listen to messages from extension host
  useEffect(() => {
    const handleMessage = (event: MessageEvent<ExtensionToWebviewMessage>) => {
      const message = event.data;
      switch (message.type) {
        case 'scanResult': {
          setFolder(message.folder);
          setFolderName(message.folderName);
          setItems(message.items);
          setSubfolders(message.subfolders);
          setStats(message.stats);
          setWorkspaceFolders(message.workspaceFolders);
          setLoading(false);
          break;
        }
        case 'svgContent': {
          setSvgCodes((prev) => ({
            ...prev,
            [message.path]: message.content,
          }));
          break;
        }
        case 'subfoldersResult': {
          setSubfolders(message.subfolders);
          break;
        }
      }
    };

    window.addEventListener('message', handleMessage);

    // Notify extension host that webview is ready
    vscode.postMessage({ type: 'ready' });

    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Compute available extensions in folder
  const availableExts = useMemo(() => {
    const map = new Map<string, number>();
    for (const it of items) {
      if (selectedType !== 'all' && it.type !== selectedType) continue;
      map.set(it.extension, (map.get(it.extension) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([ext, count]) => ({ ext, count }))
      .sort((a, b) => b.count - a.count);
  }, [items, selectedType]);

  // Filter and sort items
  const filteredItems = useMemo(() => {
    let result = items;

    // Search filter
    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (it) => it.name.toLowerCase().includes(q) || it.relativePath.toLowerCase().includes(q)
      );
    }

    // Media type filter
    if (selectedType !== 'all') {
      result = result.filter((it) => it.type === selectedType);
    }

    // Extension filter
    if (selectedExt) {
      result = result.filter((it) => it.extension === selectedExt);
    }

    // Sorting
    return [...result].sort((a, b) => {
      switch (sortBy) {
        case 'name-asc':
          return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
        case 'name-desc':
          return b.name.localeCompare(a.name, undefined, { numeric: true, sensitivity: 'base' });
        case 'size-desc':
          return b.size - a.size;
        case 'size-asc':
          return a.size - b.size;
        case 'date-desc':
          return b.mtime - a.mtime;
        case 'date-asc':
          return a.mtime - b.mtime;
        case 'type':
          return a.type.localeCompare(b.type) || a.extension.localeCompare(b.extension);
        default:
          return 0;
      }
    });
  }, [items, search, selectedType, selectedExt, sortBy]);

  // Lightbox navigation
  const currentLightboxIndex = useMemo(() => {
    if (!lightboxItem) return -1;
    return filteredItems.findIndex((it) => it.id === lightboxItem.id);
  }, [lightboxItem, filteredItems]);

  const handleNextLightbox = () => {
    if (filteredItems.length === 0 || currentLightboxIndex === -1) return;
    const nextIndex = (currentLightboxIndex + 1) % filteredItems.length;
    setLightboxItem(filteredItems[nextIndex]);
  };

  const handlePrevLightbox = () => {
    if (filteredItems.length === 0 || currentLightboxIndex === -1) return;
    const prevIndex = (currentLightboxIndex - 1 + filteredItems.length) % filteredItems.length;
    setLightboxItem(filteredItems[prevIndex]);
  };

  const handleToggleRecursive = () => {
    const nextVal = !recursive;
    setRecursive(nextVal);
    vscode.postMessage({
      type: 'scanFolder',
      folderPath: folder,
      recursive: nextVal,
    });
  };

  const handleRefresh = () => {
    vscode.postMessage({
      type: 'scanFolder',
      folderPath: folder,
      recursive,
    });
  };

  const hasFilterOrSearch = Boolean(search.trim() || selectedType !== 'all' || selectedExt);

  const clearFilters = () => {
    setSearch('');
    setSelectedType('all');
    setSelectedExt(null);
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

      {/* Header */}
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

      {/* Toolbar */}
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

      {/* Main Content Area */}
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
            onOpenLightbox={(item) => setLightboxItem(item)}
          />
        ) : (
          <MediaList
            items={filteredItems}
            onOpenLightbox={(item) => setLightboxItem(item)}
          />
        )}
      </main>

      {/* Lightbox Modal */}
      {lightboxItem && (
        <LightboxModal
          item={lightboxItem}
          currentIndex={currentLightboxIndex}
          totalItems={filteredItems.length}
          onClose={() => setLightboxItem(null)}
          onNext={handleNextLightbox}
          onPrev={handlePrevLightbox}
          svgCode={svgCodes[lightboxItem.path]}
        />
      )}
    </div>
  );
};

