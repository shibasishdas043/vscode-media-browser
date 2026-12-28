export type MediaType = 'image' | 'video' | 'audio' | 'svg' | 'font' | '3d' | 'other';

export type ViewLayoutMode =
  | 'extra-large'
  | 'large'
  | 'medium'
  | 'small'
  | 'list'
  | 'details'
  | 'tiles'
  | 'content';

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
  thumbWebviewUri?: string;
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
  | { type: 'scanFolder'; folderPath?: string; recursive?: boolean; navigationMode?: 'root' | 'preserve' }
  | { type: 'selectFolder' }
  | { type: 'openFile'; path: string }
  | { type: 'revealInExplorer'; path: string }
  | { type: 'revealInOS'; path: string }
  | { type: 'copyToClipboard'; text: string; message?: string }
  | { type: 'deleteFile'; path: string }
  | { type: 'renameFile'; path: string; newName: string }
  | { type: 'getSubfolders'; folderPath: string }
  | { type: 'getSvgContent'; path: string }
  | {
      type: 'storeThumbnail';
      path: string;
      size: number;
      mtime: number;
      width: number;
      height: number;
      webpBase64: string;
    }
  | {
      type: 'invalidateThumbnail';
      path: string;
      size: number;
      mtime: number;
    }
  | {
      type: 'readImageFallback';
      requestId: string;
      path: string;
    };

export interface InitialExtensionConfig {
  defaultView?: 'grid' | 'list';
  defaultThumbnailSize?: number;
  includeSubfoldersByDefault?: boolean;
}

export type ExtensionToWebviewMessage =
  | {
      type: 'scanResult';
      scanId: number;
      folder: string;
      folderName: string;
      items: MediaItem[];
      subfolders: SubfolderInfo[];
      stats: MediaStats;
      workspaceFolders: { name: string; path: string }[];
      isExplicitRoot?: boolean;
      recursive?: boolean;
      defaultConfig?: InitialExtensionConfig;
    }
  | { type: 'scanProgress'; scanId: number; count: number }
  | { type: 'svgContent'; path: string; content: string }
  | { type: 'subfoldersResult'; parentPath: string; subfolders: SubfolderInfo[] }
  | { type: 'fileChanged'; folder: string }
  | { type: 'visibilityChanged'; visible: boolean }
  | { type: 'cacheCleared' }
  | {
      type: 'imageFallbackData';
      requestId: string;
      mimeType: string;
      base64?: string;
      error?: string;
    }
  | { type: 'error'; message: string };

