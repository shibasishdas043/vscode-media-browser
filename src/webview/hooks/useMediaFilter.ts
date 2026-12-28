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

interface IndexedMediaItem {
  item: MediaItem;
  nameLower: string;
  relLower: string;
  size: number;
  mtime: number;
  nameRank: number;
}

export function useMediaFilter(items: MediaItem[], initialSortBy: SortOption = 'name-asc') {
  const [search, setSearch] = useState<string>('');
  const [selectedType, setSelectedType] = useState<MediaType | 'all'>('all');
  const [selectedExt, setSelectedExt] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>(initialSortBy);

  // Defer search filter computation so keystrokes remain 100% responsive without jitter
  const deferredSearch = useDeferredValue(search);

  // Precompute lowercased search fields and a single natural-name total-order rank once per scan
  const indexedItems = useMemo<IndexedMediaItem[]>(() => {
    const len = items.length;
    if (len === 0) return [];

    const order = new Array<number>(len);
    for (let i = 0; i < len; i++) {
      order[i] = i;
    }
    order.sort((ia, ib) => compareByNameAsc(items[ia], items[ib]));

    const ranks = new Int32Array(len);
    for (let rank = 0; rank < len; rank++) {
      ranks[order[rank]] = rank;
    }

    const indexed = new Array<IndexedMediaItem>(len);
    for (let i = 0; i < len; i++) {
      const it = items[i];
      const name = it.name ?? '';
      const rel = it.relativePath ?? name;
      indexed[i] = {
        item: it,
        nameLower: name.toLowerCase(),
        relLower: rel.toLowerCase(),
        size: Number.isFinite(it.size) ? it.size : 0,
        mtime: Number.isFinite(it.mtime) ? it.mtime : 0,
        nameRank: ranks[i],
      };
    }
    return indexed;
  }, [items]);

  // Pre-sort once per (items, sortBy) using O(1) integer nameRank tie-breakers
  const sortedEntries = useMemo<IndexedMediaItem[]>(() => {
    const len = indexedItems.length;
    if (len <= 1) return indexedItems;

    if (sortBy === 'name-asc') {
      const out = new Array<IndexedMediaItem>(len);
      for (let i = 0; i < len; i++) {
        out[indexedItems[i].nameRank] = indexedItems[i];
      }
      return out;
    }

    if (sortBy === 'name-desc') {
      const out = new Array<IndexedMediaItem>(len);
      for (let i = 0; i < len; i++) {
        out[len - 1 - indexedItems[i].nameRank] = indexedItems[i];
      }
      return out;
    }

    return [...indexedItems].sort((a, b) => {
      switch (sortBy) {
        case 'size-desc':
          return b.size - a.size || a.nameRank - b.nameRank;
        case 'size-asc':
          return a.size - b.size || a.nameRank - b.nameRank;
        case 'date-desc':
          return b.mtime - a.mtime || a.nameRank - b.nameRank;
        case 'date-asc':
          return a.mtime - b.mtime || a.nameRank - b.nameRank;
        case 'type':
          return (
            nameCollator.compare(a.item.type ?? '', b.item.type ?? '') ||
            nameCollator.compare(a.item.extension ?? '', b.item.extension ?? '') ||
            a.nameRank - b.nameRank
          );
        default:
          return a.nameRank - b.nameRank;
      }
    });
  }, [indexedItems, sortBy]);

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

  // Filtering is now a single O(N) scan with zero sorting and zero per-keystroke toLowerCase()
  const filteredItems = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    const hasType = selectedType !== 'all';
    const hasExt = selectedExt !== null;

    if (!q && !hasType && !hasExt) {
      return sortedEntries.map((e) => e.item);
    }

    const out: MediaItem[] = [];
    for (let i = 0; i < sortedEntries.length; i++) {
      const entry = sortedEntries[i];
      if (hasType && entry.item.type !== selectedType) continue;
      if (hasExt && entry.item.extension !== selectedExt) continue;
      if (q && !entry.nameLower.includes(q) && !entry.relLower.includes(q)) continue;
      out.push(entry.item);
    }
    return out;
  }, [sortedEntries, deferredSearch, selectedType, selectedExt]);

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
    deferredSearch,
  };
}
