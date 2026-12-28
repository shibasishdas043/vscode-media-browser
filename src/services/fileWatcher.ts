import * as path from 'path';
import * as vscode from 'vscode';
import { IGNORED_DIRS } from '../constants/mediaExtensions';
import { getMediaType } from './mediaClassifier';

/**
 * Pure filter predicate to determine whether a filesystem watcher event should trigger
 * a media rescan. Filters out ignored build/VCS folders, dot-folders, cache paths,
 * and non-media file modifications.
 */
export function shouldHandleWatcherEvent(
  watchedRoot: string,
  targetPath: string,
  isDelete: boolean,
  ignoredPrefixes: string[] = []
): boolean {
  if (!targetPath) return false;

  const normalizedTarget = path.normalize(targetPath).toLowerCase();
  for (const prefix of ignoredPrefixes) {
    if (!prefix) continue;
    let normalizedPrefix = path.normalize(prefix).toLowerCase();
    if (normalizedPrefix.length > 1 && normalizedPrefix.endsWith(path.sep)) {
      normalizedPrefix = normalizedPrefix.slice(0, -1);
    }
    if (
      normalizedTarget === normalizedPrefix ||
      normalizedTarget.startsWith(normalizedPrefix + path.sep)
    ) {
      return false;
    }
  }

  const rel = watchedRoot ? path.relative(watchedRoot, targetPath) : targetPath;
  const parts = rel.split(/[\\/]/).filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    const seg = parts[i];
    if (seg === '..') continue;
    if (IGNORED_DIRS.has(seg) || seg.startsWith('.')) {
      return false;
    }
  }

  const ext = path.extname(targetPath);
  if (isDelete) {
    // Allow extensionless deletes (could be a folder containing media),
    // ignore deletes of known non-media files (e.g. .ts, .log, .tmp).
    if (ext && getMediaType(targetPath) === null) {
      return false;
    }
    return true;
  }

  // On create or change, only react to supported media files
  return getMediaType(targetPath) !== null;
}

export class FolderWatcher implements vscode.Disposable {
  private _watcher: vscode.FileSystemWatcher | undefined;
  private _timer: NodeJS.Timeout | undefined;
  private _disposables: vscode.Disposable[] = [];
  private _watchedRoot = '';

  constructor(
    private readonly onFolderChanged: () => void,
    private readonly debounceMs = 600,
    private readonly ignoredPrefixes: string[] = []
  ) {}

  public watch(folderPath: string) {
    this.dispose();
    this._watchedRoot = folderPath;

    try {
      const pattern = new vscode.RelativePattern(folderPath, '**/*');
      this._watcher = vscode.workspace.createFileSystemWatcher(pattern);

      const schedule = (uri: vscode.Uri | undefined, isDelete: boolean) => {
        if (
          uri?.fsPath &&
          !shouldHandleWatcherEvent(this._watchedRoot, uri.fsPath, isDelete, this.ignoredPrefixes)
        ) {
          return;
        }

        if (this._timer) {
          clearTimeout(this._timer);
        }
        this._timer = setTimeout(() => {
          this._timer = undefined;
          this.onFolderChanged();
        }, this.debounceMs);
      };

      this._disposables.push(
        this._watcher.onDidCreate((uri) => schedule(uri, false)),
        this._watcher.onDidChange((uri) => schedule(uri, false)),
        this._watcher.onDidDelete((uri) => schedule(uri, true))
      );
    } catch (err) {
      console.warn('Failed to watch directory:', folderPath, err);
    }
  }

  public dispose() {
    if (this._timer) {
      clearTimeout(this._timer);
      this._timer = undefined;
    }
    if (this._watcher) {
      this._watcher.dispose();
      this._watcher = undefined;
    }
    while (this._disposables.length) {
      const d = this._disposables.pop();
      if (d) d.dispose();
    }
  }
}
