import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { IGNORED_DIRS } from '../constants/mediaExtensions';
import { formatDate, formatFileSize } from '../utils/formatters';
import { getMediaType, getMimeType, getNormalizedExtension } from './mediaClassifier';
import { ThumbnailCacheService } from './thumbnailCache';
import { MediaItem, MediaStats, MediaType, SubfolderInfo } from '../types';

const STAT_CONCURRENCY = 48;
const subfolderCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

export interface ScanFolderOptions {
  thumbnailCache?: ThumbnailCacheService;
  signal?: { aborted: boolean };
  onProgress?: (count: number) => void;
}

interface FileCandidate {
  fullPath: string;
  name: string;
  dirPath: string;
  mediaType: MediaType;
  topLevelSubfolder?: string;
}

interface NormalizedWorkspaceRoot {
  rawLength: number;
  lowerPrefix: string;
}

function normalizeWorkspaceRoots(
  workspaceFolders: readonly { uri: { fsPath: string } }[]
): NormalizedWorkspaceRoot[] {
  const roots: NormalizedWorkspaceRoot[] = [];
  for (const wf of workspaceFolders) {
    const raw = wf.uri.fsPath.replace(/\\/g, '/').replace(/\/+$/, '');
    if (!raw) continue;
    roots.push({
      rawLength: raw.length,
      lowerPrefix: raw.toLowerCase() + '/',
    });
  }
  return roots;
}

function computeRelativePathFast(
  fullPath: string,
  rootFolder: string,
  targetFolder: string,
  normalizedRoots: NormalizedWorkspaceRoot[]
): string {
  const normalizedPath = fullPath.replace(/\\/g, '/');
  const pathParts = normalizedPath.split('/').filter(Boolean);

  if (pathParts.length === 0) {
    return path.basename(fullPath);
  }

  // Search directory segments (excluding filename) from right to left without allocating a mapped array
  let storageIndex = -1;
  for (let i = pathParts.length - 2; i >= 0; i--) {
    if (pathParts[i].toLowerCase() === targetFolder) {
      storageIndex = i;
      break;
    }
  }

  if (storageIndex === -1 && targetFolder !== 'storage') {
    for (let i = pathParts.length - 2; i >= 0; i--) {
      if (pathParts[i].toLowerCase() === 'storage') {
        storageIndex = i;
        break;
      }
    }
  }

  if (storageIndex !== -1) {
    const relativeParts = pathParts.slice(storageIndex);
    if (relativeParts[0].toLowerCase() === 'storage') {
      relativeParts[0] = 'storage';
    }
    return relativeParts.join('/');
  }

  if (normalizedRoots.length > 0) {
    const normalizedLower = normalizedPath.toLowerCase();
    for (let i = 0; i < normalizedRoots.length; i++) {
      const root = normalizedRoots[i];
      if (normalizedLower.startsWith(root.lowerPrefix)) {
        const rel = normalizedPath.slice(root.rawLength + 1);
        if (rel) {
          return rel;
        }
      }
    }
  }

  const rel = path.relative(rootFolder, fullPath).replace(/\\/g, '/');
  return rel || path.basename(fullPath);
}

export function calculateStorageRelativePath(
  fullPath: string,
  rootFolder: string,
  storageFolderName: string = 'storage',
  workspaceFolders?: readonly { uri: { fsPath: string } }[]
): string {
  const targetFolder = (storageFolderName || 'storage').trim().toLowerCase();
  let folders = workspaceFolders;
  if (folders === undefined) {
    try {
      folders = vscode.workspace.workspaceFolders;
    } catch {
      folders = undefined;
    }
  }
  const normalizedRoots = folders && folders.length > 0 ? normalizeWorkspaceRoots(folders) : [];
  return computeRelativePathFast(fullPath, rootFolder, targetFolder, normalizedRoots);
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  signal: { aborted: boolean } | undefined,
  worker: (item: T) => Promise<void>
): Promise<void> {
  if (items.length === 0) return;

  let index = 0;
  const workerCount = Math.min(limit, items.length);

  const runners = Array.from({ length: workerCount }, async () => {
    while (index < items.length) {
      if (signal?.aborted) return;
      const current = items[index++];
      await worker(current);
    }
  });

  await Promise.all(runners);
}

export async function scanFolder(
  rootFolder: string,
  recursive: boolean,
  webview: vscode.Webview,
  options?: ScanFolderOptions
): Promise<{
  items: MediaItem[];
  subfolders: SubfolderInfo[];
  stats: MediaStats;
}> {
  const signal = options?.signal;
  const thumbnailCache = options?.thumbnailCache;
  const subfolderMap = new Map<string, number>();
  const candidates: FileCandidate[] = [];

  let storageFolderName = 'storage';
  try {
    const config = vscode.workspace.getConfiguration('mediaBrowser');
    storageFolderName = config.get<string>('storageFolderName', 'storage') || 'storage';
  } catch {
    storageFolderName = 'storage';
  }

  let workspaceFolders: readonly { uri: { fsPath: string } }[] = [];
  try {
    workspaceFolders = vscode.workspace.workspaceFolders || [];
  } catch {
    workspaceFolders = [];
  }

  if (thumbnailCache) {
    await thumbnailCache.ensureInitialized();
  }

  async function walk(
    currentDir: string,
    depth = 0,
    topLevelSubfolder?: string
  ): Promise<void> {
    if (signal?.aborted) return;

    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(currentDir, { withFileTypes: true });
    } catch (err) {
      console.error(`Failed to read directory ${currentDir}:`, err);
      return;
    }

    const subdirsToWalk: Array<{ dirPath: string; topSub: string }> = [];

    for (const entry of entries) {
      if (signal?.aborted) return;

      const fullPath = path.join(currentDir, entry.name);

      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name) || entry.name.startsWith('.')) {
          continue;
        }

        const rootSub = depth === 0 ? fullPath : topLevelSubfolder;
        if (depth === 0) {
          subfolderMap.set(fullPath, 0);
        }

        if (recursive && rootSub) {
          subdirsToWalk.push({ dirPath: fullPath, topSub: rootSub });
        }
      } else if (entry.isFile()) {
        const mediaType = getMediaType(entry.name);
        if (!mediaType) continue;

        candidates.push({
          fullPath,
          name: entry.name,
          dirPath: currentDir,
          mediaType,
          topLevelSubfolder,
        });
      }
    }

    if (subdirsToWalk.length > 0 && !signal?.aborted) {
      await runWithConcurrency(subdirsToWalk, 8, signal, async (sub) => {
        await walk(sub.dirPath, depth + 1, sub.topSub);
      });
    }
  }

  const targetFolder = (storageFolderName || 'storage').trim().toLowerCase();
  const normalizedRoots =
    workspaceFolders.length > 0 ? normalizeWorkspaceRoots(workspaceFolders) : [];

  await walk(rootFolder, 0);

  if (signal?.aborted) {
    return {
      items: [],
      subfolders: [],
      stats: {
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
      },
    };
  }

  const items: MediaItem[] = [];
  let processed = 0;

  await runWithConcurrency(candidates, STAT_CONCURRENCY, signal, async (cand) => {
    try {
      const stat = await fs.promises.stat(cand.fullPath);
      if (signal?.aborted) return;

      const ext = getNormalizedExtension(cand.name);
      const relativePath = computeRelativePathFast(
        cand.fullPath,
        rootFolder,
        targetFolder,
        normalizedRoots
      );
      const fileUri = vscode.Uri.file(cand.fullPath);
      const webviewUri = webview.asWebviewUri(fileUri).toString();

      let thumbWebviewUri: string | undefined;
      let width: number | undefined;
      let height: number | undefined;

      if (thumbnailCache && cand.mediaType === 'image') {
        const cached = thumbnailCache.getCached(cand.fullPath, stat.size, stat.mtimeMs);
        if (cached) {
          thumbWebviewUri = webview.asWebviewUri(vscode.Uri.file(cached.thumbPath)).toString();
          width = cached.width;
          height = cached.height;
        }
      }

      const item: MediaItem = {
        id: `${cand.fullPath}-${stat.size}-${stat.mtimeMs}`,
        name: cand.name,
        path: cand.fullPath,
        relativePath: relativePath || cand.name,
        folderPath: cand.dirPath,
        extension: ext,
        type: cand.mediaType,
        mimeType: getMimeType(cand.name),
        size: stat.size,
        formattedSize: formatFileSize(stat.size),
        mtime: stat.mtimeMs,
        formattedDate: formatDate(stat.mtimeMs),
        webviewUri,
        thumbWebviewUri,
        width,
        height,
      };

      items.push(item);

      if (cand.topLevelSubfolder) {
        subfolderMap.set(
          cand.topLevelSubfolder,
          (subfolderMap.get(cand.topLevelSubfolder) || 0) + 1
        );
      }

      processed++;
      if (!signal?.aborted && options?.onProgress && processed % 250 === 0) {
        options.onProgress(processed);
      }
    } catch (e) {
      console.error(`Error getting stats for ${cand.fullPath}`, e);
    }
  });

  // Calculate statistics
  const countsByType: Record<MediaType, number> = {
    image: 0,
    video: 0,
    audio: 0,
    svg: 0,
    font: 0,
    '3d': 0,
    other: 0,
  };

  let totalSize = 0;
  for (const it of items) {
    countsByType[it.type] = (countsByType[it.type] || 0) + 1;
    totalSize += it.size;
  }

  const stats: MediaStats = {
    totalCount: items.length,
    totalSize,
    formattedTotalSize: formatFileSize(totalSize),
    countsByType,
  };

  const subfolders: SubfolderInfo[] = Array.from(subfolderMap.entries())
    .map(([dirPath, count]) => ({
      name: path.basename(dirPath),
      path: dirPath,
      mediaCount: count,
    }))
    .sort(
      (a, b) =>
        subfolderCollator.compare(a.name, b.name) ||
        (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
    );

  return { items, subfolders, stats };
}

export async function getDirectSubfolders(parentPath: string): Promise<SubfolderInfo[]> {
  try {
    const entries = await fs.promises.readdir(parentPath, { withFileTypes: true });
    const result: SubfolderInfo[] = [];

    for (const entry of entries) {
      if (entry.isDirectory() && !IGNORED_DIRS.has(entry.name) && !entry.name.startsWith('.')) {
        result.push({
          name: entry.name,
          path: path.join(parentPath, entry.name),
        });
      }
    }
    return result.sort(
      (a, b) =>
        subfolderCollator.compare(a.name, b.name) ||
        (a.path < b.path ? -1 : a.path > b.path ? 1 : 0)
    );
  } catch (err) {
    console.error(`Failed to list subfolders in ${parentPath}`, err);
    return [];
  }
}
