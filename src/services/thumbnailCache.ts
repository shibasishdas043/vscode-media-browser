import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';

export const THUMBNAIL_TARGET_WIDTH = 360;
const MAX_CACHE_BYTES = 150 * 1024 * 1024; // 150 MB
const PRUNE_TARGET_BYTES = 125 * 1024 * 1024; // Hysteresis target (125 MB)
const MAX_CACHE_ENTRIES = 5000;
const PRUNE_TARGET_ENTRIES = 4200;
const INDEX_FILE_NAME = 'index.json';
const CACHE_VERSION = 1;

export interface ThumbnailMeta {
  width: number;
  height: number;
  bytes: number;
  lastAccess: number;
}

interface PersistedIndex {
  version: number;
  entries: Record<string, ThumbnailMeta>;
}

/**
 * Persistent LRU disk cache for downscaled WebP image thumbnails and natural dimensions.
 * Uses an in-memory index map for O(1) lookups during folder scanning and flushes
 * metadata updates asynchronously with atomic renames.
 */
export class ThumbnailCacheService implements vscode.Disposable {
  public readonly cacheDir: string;
  public readonly cacheUri: vscode.Uri;

  private readonly _entries = new Map<string, ThumbnailMeta>();
  private _totalBytes = 0;
  private _initialized = false;
  private _initPromise: Promise<void> | null = null;
  private _dirty = false;
  private _flushTimer: NodeJS.Timeout | undefined;
  private _pruning = false;
  private _disposed = false;

  constructor(storageRootPath: string) {
    this.cacheDir = path.join(storageRootPath, 'thumb-cache');
    this.cacheUri = vscode.Uri.file(this.cacheDir);
  }

  public static buildKey(
    filePath: string,
    size: number,
    mtimeMs: number,
    targetWidth: number = THUMBNAIL_TARGET_WIDTH
  ): string {
    const normalizedPath = path.normalize(filePath);
    return crypto
      .createHash('sha1')
      .update(`${normalizedPath}|${size}|${Math.round(mtimeMs)}|${targetWidth}`)
      .digest('hex');
  }

  public async ensureInitialized(): Promise<void> {
    if (this._initialized) return;
    if (this._initPromise) return this._initPromise;

    this._initPromise = (async () => {
      try {
        await fs.promises.mkdir(this.cacheDir, { recursive: true });
        const indexPath = path.join(this.cacheDir, INDEX_FILE_NAME);
        const raw = await fs.promises.readFile(indexPath, 'utf8');
        const parsed = JSON.parse(raw) as PersistedIndex;

        if (parsed && parsed.version === CACHE_VERSION && parsed.entries) {
          let total = 0;
          for (const [key, meta] of Object.entries(parsed.entries)) {
            if (
              meta &&
              typeof meta.width === 'number' &&
              typeof meta.height === 'number' &&
              typeof meta.bytes === 'number' &&
              typeof meta.lastAccess === 'number'
            ) {
              this._entries.set(key, meta);
              total += meta.bytes;
            }
          }
          this._totalBytes = total;
        }
      } catch {
        // Fresh cache or unreadable index: start cleanly
      } finally {
        this._initialized = true;
      }
    })();

    return this._initPromise;
  }

  /**
   * Fast in-memory lookup used during folder scans.
   * Updates lastAccess in memory and returns the cached file path + dimensions if present.
   */
  public getCached(
    filePath: string,
    size: number,
    mtimeMs: number
  ): { thumbPath: string; width: number; height: number } | null {
    if (!this._initialized) return null;

    const key = ThumbnailCacheService.buildKey(filePath, size, mtimeMs);
    const meta = this._entries.get(key);
    if (!meta) return null;

    meta.lastAccess = Date.now();
    this._scheduleFlush();

    return {
      thumbPath: path.join(this.cacheDir, `${key}.webp`),
      width: meta.width,
      height: meta.height,
    };
  }

  /**
   * Removes an entry from the index when the webview reports a missing/corrupt cached file.
   */
  public invalidate(filePath: string, size: number, mtimeMs: number): void {
    const key = ThumbnailCacheService.buildKey(filePath, size, mtimeMs);
    const existing = this._entries.get(key);
    if (existing) {
      this._totalBytes = Math.max(0, this._totalBytes - existing.bytes);
      this._entries.delete(key);
      this._scheduleFlush();
    }
  }

  /**
   * Persists a WebP thumbnail buffer and image dimensions to disk.
   */
  public async put(
    filePath: string,
    size: number,
    mtimeMs: number,
    width: number,
    height: number,
    webpBuffer: Buffer
  ): Promise<string | null> {
    if (this._disposed || webpBuffer.length === 0) return null;
    await this.ensureInitialized();

    const key = ThumbnailCacheService.buildKey(filePath, size, mtimeMs);
    const thumbPath = path.join(this.cacheDir, `${key}.webp`);

    try {
      await fs.promises.writeFile(thumbPath, webpBuffer);

      const previous = this._entries.get(key);
      if (previous) {
        this._totalBytes = Math.max(0, this._totalBytes - previous.bytes);
      }

      const bytes = webpBuffer.length;
      this._entries.set(key, {
        width,
        height,
        bytes,
        lastAccess: Date.now(),
      });
      this._totalBytes += bytes;

      this._scheduleFlush();

      if (this._totalBytes > MAX_CACHE_BYTES || this._entries.size > MAX_CACHE_ENTRIES) {
        void this._pruneIfNeeded();
      }

      return thumbPath;
    } catch (err) {
      console.warn('Failed to write thumbnail cache entry:', err);
      return null;
    }
  }

  public getStats(): { entryCount: number; totalBytes: number } {
    return {
      entryCount: this._entries.size,
      totalBytes: this._totalBytes,
    };
  }

  public async clear(): Promise<void> {
    this._entries.clear();
    this._totalBytes = 0;
    this._dirty = false;
    if (this._flushTimer) {
      clearTimeout(this._flushTimer);
      this._flushTimer = undefined;
    }

    try {
      const files = await fs.promises.readdir(this.cacheDir);
      await Promise.all(
        files.map((file) =>
          fs.promises.unlink(path.join(this.cacheDir, file)).catch(() => {})
        )
      );
    } catch {
      // Directory may not exist yet
    }
  }

  private _scheduleFlush(): void {
    if (this._disposed) return;
    this._dirty = true;
    if (this._flushTimer) return;

    this._flushTimer = setTimeout(() => {
      this._flushTimer = undefined;
      void this.flushIndex();
    }, 1500);
  }

  public async flushIndex(): Promise<void> {
    if (!this._dirty || !this._initialized) return;
    this._dirty = false;

    const indexPath = path.join(this.cacheDir, INDEX_FILE_NAME);
    const tempPath = path.join(this.cacheDir, `${INDEX_FILE_NAME}.tmp`);

    try {
      await fs.promises.mkdir(this.cacheDir, { recursive: true });
      const payload: PersistedIndex = {
        version: CACHE_VERSION,
        entries: Object.fromEntries(this._entries),
      };
      await fs.promises.writeFile(tempPath, JSON.stringify(payload), 'utf8');
      await fs.promises.rename(tempPath, indexPath);
    } catch (err) {
      console.warn('Failed to flush thumbnail cache index:', err);
    }
  }

  private async _pruneIfNeeded(): Promise<void> {
    if (this._pruning || this._disposed) return;
    if (this._totalBytes <= MAX_CACHE_BYTES && this._entries.size <= MAX_CACHE_ENTRIES) {
      return;
    }

    this._pruning = true;
    try {
      const sorted = Array.from(this._entries.entries()).sort(
        (a, b) => a[1].lastAccess - b[1].lastAccess
      );

      for (const [key, meta] of sorted) {
        if (this._totalBytes <= PRUNE_TARGET_BYTES && this._entries.size <= PRUNE_TARGET_ENTRIES) {
          break;
        }
        this._entries.delete(key);
        this._totalBytes = Math.max(0, this._totalBytes - meta.bytes);
        await fs.promises.unlink(path.join(this.cacheDir, `${key}.webp`)).catch(() => {});
      }

      this._dirty = true;
      await this.flushIndex();
    } finally {
      this._pruning = false;
    }
  }

  public dispose(): void {
    this._disposed = true;
    if (this._flushTimer) {
      clearTimeout(this._flushTimer);
      this._flushTimer = undefined;
    }
    if (this._dirty && this._initialized) {
      // Best-effort synchronous flush on extension shutdown
      try {
        const indexPath = path.join(this.cacheDir, INDEX_FILE_NAME);
        const payload: PersistedIndex = {
          version: CACHE_VERSION,
          entries: Object.fromEntries(this._entries),
        };
        fs.mkdirSync(this.cacheDir, { recursive: true });
        fs.writeFileSync(indexPath, JSON.stringify(payload), 'utf8');
        this._dirty = false;
      } catch {
        // Ignore shutdown flush errors
      }
    }
  }
}
