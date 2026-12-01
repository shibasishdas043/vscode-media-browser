import { useState, useMemo, useCallback, useDeferredValue } from 'react';
import { MediaItem, MediaType } from '../../types';
import { SortOption } from '../components/Toolbar';

export const nameCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

function compareExactStrings(a: string, b: string): number {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

function compareByNameAsc(a: MediaItem, b: MediaItem): number {
  const aName = a.name ?? '';
  const bName = b.name ?? '';
  const aRel = a.relativePath ?? aName;
  const bRel = b.relativePath ?? bName;
  const aPath = a.path ?? aRel;
  const bPath = b.path ?? bRel;
  return (
    nameCollator.compare(aName, bName) ||
    nameCollator.compare(aRel, bRel) ||
    compareExactStrings(aName, bName) ||
    compareExactStrings(aPath, bPath)
  );
}

export function sortMediaItems(items: MediaItem[], sortBy: SortOption): MediaItem[] {
  return [...items].sort((a, b) => {
    const aSize = Number.isFinite(a.size) ? a.size : 0;
    const bSize = Number.isFinite(b.size) ? b.size : 0;
    const aTime = Number.isFinite(a.mtime) ? a.mtime : 0;
    const bTime = Number.isFinite(b.mtime) ? b.mtime : 0;

    switch (sortBy) {
      case 'name-asc':
        return compareByNameAsc(a, b);
      case 'name-desc':
        return -compareByNameAsc(a, b);
      case 'size-desc':
        return bSize - aSize || compareByNameAsc(a, b);
      case 'size-asc':
        return aSize - bSize || compareByNameAsc(a, b);
      case 'date-desc':
        return bTime - aTime || compareByNameAsc(a, b);
      case 'date-asc':
        return aTime - bTime || compareByNameAsc(a, b);
      case 'type':
        return (
          nameCollator.compare(a.type ?? '', b.type ?? '') ||
          nameCollator.compare(a.extension ?? '', b.extension ?? '') ||
          compareByNameAsc(a, b)
        );
      default:
        return 0;
    }
  });
}

export function useMediaFilter(items: MediaItem[], initialSortBy: SortOption = 'name-asc') {
  const [search, setSearch] = useState<string>('');
  const [selectedType, setSelectedType] = useState<MediaType | 'all'>('all');
  const [selectedExt, setSelectedExt] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>(initialSortBy);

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
      .sort((a, b) => b.count - a.count || nameCollator.compare(a.ext, b.ext));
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

    return sortMediaItems(result, sortBy);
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
