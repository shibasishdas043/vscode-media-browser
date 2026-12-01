import { SubfolderInfo } from '../../types';

export interface FolderHistoryState {
  entries: string[];
  index: number;
}

export interface AnchoredRootState {
  rootFolder: string;
  subfolders: SubfolderInfo[];
}

export const MAX_FOLDER_HISTORY = 50;

const subfolderNameCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

export function createInitialFolderHistory(): FolderHistoryState {
  return { entries: [], index: -1 };
}

/**
 * Resets navigation history to a single active root folder so clicking Backward
 * stops at that root and cannot rewind into previously opened roots.
 */
export function resetFolderHistory(rootFolder: string): FolderHistoryState {
  if (!rootFolder) return createInitialFolderHistory();
  return { entries: [rootFolder], index: 0 };
}

export function createInitialAnchoredRoot(): AnchoredRootState {
  return { rootFolder: '', subfolders: [] };
}

/**
 * Normalizes a folder path into a canonical key for equality comparison across
 * trailing separators and Windows drive-letter casing.
 */
export function normalizeFolderComparisonKey(folderPath: string): string {
  if (!folderPath) return '';

  const isWindows = /^[A-Za-z]:/.test(folderPath) || folderPath.includes('\\');
  const slashNormalized = isWindows
    ? folderPath.replace(/\//g, '\\')
    : folderPath.replace(/\\/g, '/');

  if (slashNormalized === '/' || /^[A-Za-z]:\\?$/.test(slashNormalized)) {
    return isWindows
      ? `${slashNormalized[0].toLowerCase()}:\\`
      : '/';
  }

  const trimmed = slashNormalized.replace(/[\\/]+$/, '');
  return isWindows ? trimmed.toLowerCase() : trimmed;
}

export function isSameFolderPath(a: string, b: string): boolean {
  if (!a || !b) return false;
  return normalizeFolderComparisonKey(a) === normalizeFolderComparisonKey(b);
}

/**
 * Checks whether `folderPath` equals `ancestorPath` or is nested beneath it,
 * respecting path separator boundaries so prefixes like `D:\Wall` vs `D:\Wallpapers` never collide.
 */
export function isFolderSameOrDescendant(folderPath: string, ancestorPath: string): boolean {
  if (!folderPath || !ancestorPath) return false;
  const targetKey = normalizeFolderComparisonKey(folderPath);
  const ancestorKey = normalizeFolderComparisonKey(ancestorPath);
  if (!targetKey || !ancestorKey) return false;
  if (targetKey === ancestorKey) return true;

  if (ancestorKey === '/' || /^[a-z]:\\$/.test(ancestorKey)) {
    return targetKey.startsWith(ancestorKey);
  }
  const sep = ancestorKey.includes('\\') ? '\\' : '/';
  return targetKey.startsWith(ancestorKey + sep);
}

function sortSubfoldersNaturally(subfolders: SubfolderInfo[]): SubfolderInfo[] {
  return [...subfolders].sort(
    (a, b) =>
      subfolderNameCollator.compare(a.name, b.name) ||
      (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
  );
}

/**
 * Keeps the opened root folder and its direct subfolders anchored while the user
 * jumps among subfolders underneath it. Resets only when explicitly opening a new root
 * folder or navigating outside the anchored subtree.
 */
export function updateAnchoredRoot(
  state: AnchoredRootState,
  folder: string,
  subfolders: SubfolderInfo[],
  isExplicitRoot = false
): AnchoredRootState {
  if (!folder) return state;

  if (
    !state.rootFolder ||
    isExplicitRoot ||
    !isFolderSameOrDescendant(folder, state.rootFolder)
  ) {
    return {
      rootFolder: folder,
      subfolders: sortSubfoldersNaturally(subfolders),
    };
  }

  if (isSameFolderPath(folder, state.rootFolder)) {
    return {
      rootFolder: state.rootFolder,
      subfolders: sortSubfoldersNaturally(subfolders),
    };
  }

  return state;
}

export function canGoBack(state: FolderHistoryState): boolean {
  return state.index > 0 && state.index < state.entries.length;
}

export function canGoForward(state: FolderHistoryState): boolean {
  return state.index >= 0 && state.index < state.entries.length - 1;
}

export function getBackFolder(state: FolderHistoryState): string | null {
  return canGoBack(state) ? state.entries[state.index - 1] : null;
}

export function getForwardFolder(state: FolderHistoryState): string | null {
  return canGoForward(state) ? state.entries[state.index + 1] : null;
}

export function getFolderDisplayName(folderPath: string | null): string {
  if (!folderPath) return '';
  if (folderPath === '/') return '/';
  if (/^[A-Za-z]:[\\/]?$/.test(folderPath)) {
    return `${folderPath[0].toUpperCase()}:\\`;
  }
  const trimmed = folderPath.replace(/[\\/]+$/, '');
  const parts = trimmed.split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] || folderPath;
}

/**
 * Records an observed folder scan result. When `isRootReset` is true (opening a new root),
 * history resets cleanly so Backward stops on the new root. Otherwise, if `folder` matches
 * the active history cursor (refresh / Back / Forward), history is preserved untouched.
 */
export function recordFolderVisit(
  state: FolderHistoryState,
  folder: string,
  isRootReset = false
): FolderHistoryState {
  if (!folder) return state;

  if (isRootReset) {
    return resetFolderHistory(folder);
  }

  const current =
    state.index >= 0 && state.index < state.entries.length
      ? state.entries[state.index]
      : null;

  if (current && isSameFolderPath(current, folder)) {
    return state;
  }

  const baseEntries =
    state.index >= 0
      ? state.entries.slice(0, state.index + 1)
      : [];
  let nextEntries = [...baseEntries, folder];

  if (nextEntries.length > MAX_FOLDER_HISTORY) {
    nextEntries = nextEntries.slice(nextEntries.length - MAX_FOLDER_HISTORY);
  }

  return {
    entries: nextEntries,
    index: nextEntries.length - 1,
  };
}

/**
 * Moves the history cursor backward (`delta = -1`) or forward (`delta = +1`)
 * and returns the next history state together with the target folder path.
 */
export function stepFolderHistory(
  state: FolderHistoryState,
  delta: -1 | 1
): { nextState: FolderHistoryState; targetFolder: string | null } {
  const nextIndex = state.index + delta;
  if (nextIndex < 0 || nextIndex >= state.entries.length) {
    return { nextState: state, targetFolder: null };
  }

  return {
    nextState: {
      entries: state.entries,
      index: nextIndex,
    },
    targetFolder: state.entries[nextIndex],
  };
}
