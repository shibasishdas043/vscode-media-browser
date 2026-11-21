export type MediaType = 'image' | 'video' | 'audio' | 'svg' | 'font' | '3d' | 'other';

export interface MediaItem {
  id: string;
  name: string;
  path: string;
  relativePath: string;
  folderPath: string;
  extension: string;
  type: MediaType;
  mimeType: string;
  size: number;
  formattedSize: string;
  mtime: number;
  formattedDate: string;
  webviewUri: string;
  width?: number;
  height?: number;
  duration?: number;
}

export interface MediaStats {
  totalCount: number;
  totalSize: number;
  formattedTotalSize: string;
  countsByType: Record<MediaType, number>;
}

export interface SubfolderInfo {
  name: string;
  path: string;
  mediaCount?: number;
}

export interface ScanOptions {
  folderPath: string;
  recursive: boolean;
}

export type WebviewToExtensionMessage =
  | { type: 'ready' }
  | { type: 'scanFolder'; folderPath?: string; recursive?: boolean }
  | { type: 'selectFolder' }
  | { type: 'openFile'; path: string }
  | { type: 'revealInExplorer'; path: string }
  | { type: 'revealInOS'; path: string }
  | { type: 'copyToClipboard'; text: string; message?: string }
  | { type: 'deleteFile'; path: string }
  | { type: 'renameFile'; path: string; newName: string }
  | { type: 'getSubfolders'; folderPath: string }
  | { type: 'getSvgContent'; path: string };

export type ExtensionToWebviewMessage =
  | {
      type: 'scanResult';
      folder: string;
      folderName: string;
      items: MediaItem[];
      subfolders: SubfolderInfo[];
      stats: MediaStats;
      workspaceFolders: { name: string; path: string }[];
    }
  | { type: 'scanProgress'; count: number }
  | { type: 'svgContent'; path: string; content: string }
  | { type: 'subfoldersResult'; parentPath: string; subfolders: SubfolderInfo[] }
  | { type: 'fileChanged'; folder: string }
  | { type: 'error'; message: string };

