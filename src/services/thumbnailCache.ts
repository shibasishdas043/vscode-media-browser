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
  private _flushPromise: Promise<void> | null = null;
  private _pruning = false;
  private _disposed = false;
  private _generation = 0;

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
          // Sort once on load so Map insertion order mirrors LRU order (oldest first)
          const validEntries: Array<[string, ThumbnailMeta]> = [];
          let total = 0;
          for (const [key, meta] of Object.entries(parsed.entries)) {
            if (
              meta &&
              typeof meta.width === 'number' &&
              typeof meta.height === 'number' &&
              typeof meta.bytes === 'number' &&
              typeof meta.lastAccess === 'number'
            ) {
              validEntries.push([key, meta]);
              total += meta.bytes;
            }
          }
          validEntries.sort((a, b) => a[1].lastAccess - b[1].lastAccess);
          for (const [key, meta] of validEntries) {
            this._entries.set(key, meta);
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
   * Updates lastAccess and LRU position in memory and returns the cached file path + dimensions if present.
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
    // Move to tail so Map preserves strict LRU order for O(k) eviction
    this._entries.delete(key);
    this._entries.set(key, meta);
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
    // Capture generation before any await so clear() called synchronously afterwards aborts this put
    const putGen = this._generation;
    await this.ensureInitialized();
    if (this._disposed || this._generation !== putGen) return null;

    const key = ThumbnailCacheService.buildKey(filePath, size, mtimeMs);
    const thumbPath = path.join(this.cacheDir, `${key}.webp`);

    try {
      await fs.promises.writeFile(thumbPath, webpBuffer);

      // Guard against clear() or dispose() completing while write was in-flight
      if (this._disposed || this._generation !== putGen) {
        await fs.promises.unlink(thumbPath).catch(() => {});
        return null;
      }

      const previous = this._entries.get(key);
      if (previous) {
        this._totalBytes = Math.max(0, this._totalBytes - previous.bytes);
        this._entries.delete(key);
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
    this._generation++;
    this._entries.clear();
    this._totalBytes = 0;
    this._dirty = false;
    if (this._flushTimer) {
      clearTimeout(this._flushTimer);
      this._flushTimer = undefined;
    }

    if (this._flushPromise) {
      await this._flushPromise.catch(() => {});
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
    if (!this._initialized) return;
    while (this._flushPromise) {
      await this._flushPromise;
    }
    if (!this._dirty) return;

    this._flushPromise = (async () => {
      const flushGen = this._generation;
      while (this._dirty && !this._disposed && this._generation === flushGen) {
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
          if (this._generation !== flushGen) {
            await fs.promises.unlink(tempPath).catch(() => {});
            break;
          }
          await fs.promises.rename(tempPath, indexPath);
        } catch (err) {
          this._dirty = true;
          console.warn('Failed to flush thumbnail cache index:', err);
          break;
        }
      }
    })();

    try {
      await this._flushPromise;
    } finally {
      this._flushPromise = null;
    }
  }

  private async _pruneIfNeeded(): Promise<void> {
    if (this._pruning || this._disposed) return;
    if (this._totalBytes <= MAX_CACHE_BYTES && this._entries.size <= MAX_CACHE_ENTRIES) {
      return;
    }

    this._pruning = true;
    const pruneGen = this._generation;
    try {
      // Map is maintained in strict LRU order (oldest entries first)
      const toRemove: string[] = [];
      for (const [key, meta] of this._entries.entries()) {
        if (this._totalBytes <= PRUNE_TARGET_BYTES && this._entries.size <= PRUNE_TARGET_ENTRIES) {
          break;
        }
        this._entries.delete(key);
        this._totalBytes = Math.max(0, this._totalBytes - meta.bytes);
        toRemove.push(key);
      }

      if (toRemove.length > 0) {
        await Promise.all(
          toRemove.map((key) =>
            fs.promises.unlink(path.join(this.cacheDir, `${key}.webp`)).catch(() => {})
          )
        );
        if (!this._disposed && this._generation === pruneGen) {
          this._dirty = true;
          await this.flushIndex();
        }
      }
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
