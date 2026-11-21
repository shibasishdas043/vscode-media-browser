import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { MediaItem, MediaStats, MediaType, SubfolderInfo } from './types';

export const MEDIA_EXTENSIONS: Record<string, MediaType> = {
  // Images
  '.png': 'image',
  '.jpg': 'image',
  '.jpeg': 'image',
  '.webp': 'image',
  '.gif': 'image',
  '.bmp': 'image',
  '.ico': 'image',
  '.avif': 'image',
  '.tiff': 'image',
  '.tif': 'image',
  '.apng': 'image',

  // SVG
  '.svg': 'svg',

  // Video
  '.mp4': 'video',
  '.webm': 'video',
  '.ogg': 'video',
  '.mov': 'video',
  '.mkv': 'video',
  '.m4v': 'video',

  // Audio
  '.mp3': 'audio',
  '.wav': 'audio',
  '.flac': 'audio',
  '.aac': 'audio',
  '.m4a': 'audio',
  '.oga': 'audio',

  // Fonts
  '.ttf': 'font',
  '.woff': 'font',
  '.woff2': 'font',
  '.otf': 'font',

  // 3D
  '.gltf': '3d',
  '.glb': '3d',
  '.obj': '3d',
  '.stl': '3d',
};

const MIME_TYPES: Record<string, string> = {
  // Images
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
  '.tiff': 'image/tiff',
  '.tif': 'image/tiff',
  '.apng': 'image/apng',
  '.svg': 'image/svg+xml',

  // Videos
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'video/ogg',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.m4v': 'video/x-m4v',

  // Audio
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.aac': 'audio/aac',
  '.m4a': 'audio/mp4',
  '.oga': 'audio/ogg',

  // Fonts
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.otf': 'font/otf',

  // 3D
  '.gltf': 'model/gltf+json',
  '.glb': 'model/gltf-binary',
  '.obj': 'text/plain',
  '.stl': 'model/stl',
};

export const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.svn',
  '.hg',
  '.vscode',
  'dist',
  'out',
  'build',
  '.next',
  '.nuxt',
  'coverage',
  '.cache',
  '__pycache__',
  '.turbo',
  '.idea',
]);

export function getMediaType(filePath: string): MediaType | null {
  const ext = path.extname(filePath).toLowerCase();
  return MEDIA_EXTENSIONS[ext] || null;
}

export function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const val = bytes / Math.pow(k, i);
  return `${val < 10 ? val.toFixed(1) : Math.round(val)} ${sizes[i]}`;
}

export function formatDate(timestamp: number): string {
  const date = new Date(timestamp);
  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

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
          const ext = path.extname(entry.name).toLowerCase();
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

