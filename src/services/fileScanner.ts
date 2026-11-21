import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { IGNORED_DIRS } from '../constants/mediaExtensions';
import { formatDate, formatFileSize } from '../utils/formatters';
import { getMediaType, getMimeType, getNormalizedExtension } from './mediaClassifier';
import { MediaItem, MediaStats, MediaType, SubfolderInfo } from '../types';

export async function scanFolder(
  rootFolder: string,
  recursive: boolean,
  webview: vscode.Webview
): Promise<{
  items: MediaItem[];
  subfolders: SubfolderInfo[];
  stats: MediaStats;
}> {
  const items: MediaItem[] = [];
  const subfolderMap = new Map<string, number>();

  async function walk(currentDir: string, depth = 0): Promise<void> {
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(currentDir, { withFileTypes: true });
    } catch (err) {
      console.error(`Failed to read directory ${currentDir}:`, err);
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);

      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name) || entry.name.startsWith('.')) {
          continue;
        }

        if (depth === 0) {
          subfolderMap.set(fullPath, 0);
        }

        if (recursive) {
          await walk(fullPath, depth + 1);
        }
      } else if (entry.isFile()) {
        const mediaType = getMediaType(entry.name);
        if (!mediaType) continue;

        try {
          const stat = await fs.promises.stat(fullPath);
          const ext = getNormalizedExtension(entry.name);
          const relativePath = path.relative(rootFolder, fullPath);
          const fileUri = vscode.Uri.file(fullPath);
          const webviewUri = webview.asWebviewUri(fileUri).toString();

          const item: MediaItem = {
            id: `${entry.name}-${stat.size}-${stat.mtimeMs}`,
            name: entry.name,
            path: fullPath,
            relativePath: relativePath || entry.name,
            folderPath: currentDir,
            extension: ext,
            type: mediaType,
            mimeType: getMimeType(entry.name),
            size: stat.size,
            formattedSize: formatFileSize(stat.size),
            mtime: stat.mtimeMs,
            formattedDate: formatDate(stat.mtimeMs),
            webviewUri,
          };

          items.push(item);

          // Update root subfolder media count
          if (depth > 0) {
            for (const rootSub of subfolderMap.keys()) {
              if (fullPath.startsWith(rootSub)) {
                subfolderMap.set(rootSub, (subfolderMap.get(rootSub) || 0) + 1);
                break;
              }
            }
          }
        } catch (e) {
          console.error(`Error getting stats for ${fullPath}`, e);
        }
      }
    }
  }

  await walk(rootFolder, 0);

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

  const subfolders: SubfolderInfo[] = Array.from(subfolderMap.entries()).map(([dirPath, count]) => ({
    name: path.basename(dirPath),
    path: dirPath,
    mediaCount: count,
  }));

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
    return result;
  } catch (err) {
    console.error(`Failed to list subfolders in ${parentPath}`, err);
    return [];
  }
}

