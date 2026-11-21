import { useState, useMemo, useCallback, useDeferredValue } from 'react';
import { MediaItem, MediaType } from '../../types';
import { SortOption } from '../components/Toolbar';

export function useMediaFilter(items: MediaItem[]) {
  const [search, setSearch] = useState<string>('');
  const [selectedType, setSelectedType] = useState<MediaType | 'all'>('all');
  const [selectedExt, setSelectedExt] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('name-asc');

  // Defer search filter computation so keystrokes remain 100% responsive without jitter
  const deferredSearch = useDeferredValue(search);

  // Compute available extension chips with counts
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

    // Search query using deferred value to keep typing silky smooth
    const trimmed = deferredSearch.trim();
    if (trimmed) {
      const q = trimmed.toLowerCase();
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
  }, [items, deferredSearch, selectedType, selectedExt, sortBy]);

  const hasFilterOrSearch = Boolean(search.trim() || selectedType !== 'all' || selectedExt);

  const clearFilters = useCallback(() => {
    setSearch('');
    setSelectedType('all');
    setSelectedExt(null);
  }, []);

  return {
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
  };
}
