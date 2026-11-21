import * as path from 'path';
import { MEDIA_EXTENSIONS, MIME_TYPES } from '../constants/mediaExtensions';
import { MediaType } from '../types';

export function getMediaType(filePath: string): MediaType | null {
  const ext = path.extname(filePath).toLowerCase();
  return MEDIA_EXTENSIONS[ext] || null;
}

export function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

export function isSupportedMedia(filePath: string): boolean {
  return getMediaType(filePath) !== null;
}

export function getNormalizedExtension(filePath: string): string {
  return path.extname(filePath).toLowerCase();
}

