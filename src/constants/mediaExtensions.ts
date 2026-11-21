import { MediaType } from '../types';

export const MEDIA_EXTENSIONS: Record<string, MediaType> = {
  // Raster Images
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

  // Vector Graphics
  '.svg': 'svg',

  // Video Formats
  '.mp4': 'video',
  '.webm': 'video',
  '.ogg': 'video',
  '.mov': 'video',
  '.mkv': 'video',
  '.m4v': 'video',

  // Audio Formats
  '.mp3': 'audio',
  '.wav': 'audio',
  '.flac': 'audio',
  '.aac': 'audio',
  '.m4a': 'audio',
  '.oga': 'audio',

  // Web Fonts
  '.ttf': 'font',
  '.woff': 'font',
  '.woff2': 'font',
  '.otf': 'font',

  // 3D Assets & Models
  '.gltf': '3d',
  '.glb': '3d',
  '.obj': '3d',
  '.stl': '3d',
};

export const MIME_TYPES: Record<string, string> = {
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

