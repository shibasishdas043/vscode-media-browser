import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import {
  copyTextToClipboard,
  deleteFileToTrash,
  openFileInEditor,
  readSvgContent,
  renameFile,
  revealInExplorer,
  revealInOS,
  selectFolderDialog,
} from '../services/fileOperations';
import { scanFolder, getDirectSubfolders } from '../services/fileScanner';
import { FolderWatcher } from '../services/fileWatcher';
import { getMimeType } from '../services/mediaClassifier';
import { ThumbnailCacheService } from '../services/thumbnailCache';
import { getWebviewHtml } from './webviewHtml';
import {
  ExtensionToWebviewMessage,
  InitialExtensionConfig,
  WebviewToExtensionMessage,
} from '../types';

const MAX_FALLBACK_READ_BYTES = 50 * 1024 * 1024; // 50 MB guard

function normalizePathKey(p: string): string {
  const n = path.normalize(p);
  const trimmed = n.length > 1 && n.endsWith(path.sep) && !/^[A-Za-z]:\\$/.test(n)
    ? n.slice(0, -1)
    : n;
  return process.platform === 'win32' ? trimmed.toLowerCase() : trimmed;
}

export class MediaBrowserPanel {
  public static currentPanel: MediaBrowserPanel | undefined;
  public static readonly viewType = 'mediaBrowser';

  private readonly _panel: vscode.WebviewPanel;
  private readonly _extensionUri: vscode.Uri;
  private readonly _thumbnailCache: ThumbnailCacheService | undefined;
  private _disposables: vscode.Disposable[] = [];
  private _currentFolder: string;
  private _recursive: boolean = false;
  private _watcher: FolderWatcher;
  private _scanGeneration = 0;
  private _activeScanSignal: { aborted: boolean } | undefined;
  private _pendingExplicitRoot = false;
  private _defaultConfig: InitialExtensionConfig;
  private _disposed = false;

  public static createOrShow(
    extensionUri: vscode.Uri,
    initialFolder?: string,
    thumbnailCache?: ThumbnailCacheService
  ) {
    const column = vscode.window.activeTextEditor
      ? vscode.window.activeTextEditor.viewColumn
      : undefined;

    const targetFolder = initialFolder || MediaBrowserPanel.getDefaultFolder();

    if (MediaBrowserPanel.currentPanel) {
      MediaBrowserPanel.currentPanel._panel.reveal(column);
      if (
        initialFolder &&
        normalizePathKey(initialFolder) !==
          normalizePathKey(MediaBrowserPanel.currentPanel._currentFolder)
      ) {
        MediaBrowserPanel.currentPanel.setFolder(initialFolder);
      }
      return;
    }

    const localRoots = MediaBrowserPanel.buildLocalResourceRoots(
      extensionUri,
      targetFolder,
      thumbnailCache
    );

    const panel = vscode.window.createWebviewPanel(
      MediaBrowserPanel.viewType,
      'Media Browser',
      column || vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: localRoots,
      }
    );

    MediaBrowserPanel.currentPanel = new MediaBrowserPanel(
      panel,
      extensionUri,
      targetFolder,
      thumbnailCache
    );
  }

  private static buildLocalResourceRoots(
    extensionUri: vscode.Uri,
    folderPath: string,
    thumbnailCache?: ThumbnailCacheService
  ): vscode.Uri[] {
    const folderUri = vscode.Uri.file(folderPath);
    const parsed = path.parse(folderPath);
    const driveRoot = parsed.root ? vscode.Uri.file(parsed.root) : folderUri;
    const workspaceRoots = (vscode.workspace.workspaceFolders || []).map((wf) => wf.uri);

    const roots = [extensionUri, ...workspaceRoots, folderUri, driveRoot];
    if (thumbnailCache) {
      roots.push(thumbnailCache.cacheUri);
    }
    return roots;
  }

  private static getDefaultFolder(): string {
    if (vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
      return vscode.workspace.workspaceFolders[0].uri.fsPath;
    }
    return process.cwd();
  }

  private constructor(
    panel: vscode.WebviewPanel,
    extensionUri: vscode.Uri,
    initialFolder: string,
    thumbnailCache?: ThumbnailCacheService
  ) {
    this._panel = panel;
    this._extensionUri = extensionUri;
    this._currentFolder = initialFolder;
    this._thumbnailCache = thumbnailCache;

    const config = vscode.workspace.getConfiguration('mediaBrowser');
    this._recursive = config.get<boolean>('includeSubfoldersByDefault', false);
    this._defaultConfig = {
      defaultView: config.get<'grid' | 'list'>('defaultView', 'grid'),
      defaultThumbnailSize: config.get<number>('defaultThumbnailSize', 180),
      includeSubfoldersByDefault: this._recursive,
    };

    this._updateTitle();
    this._panel.iconPath = vscode.Uri.joinPath(this._extensionUri, 'resources', 'media-icon.svg');

    // Set webview HTML content
    this._panel.webview.html = getWebviewHtml(this._panel.webview, this._extensionUri);

    // Setup filtered folder file watcher
    const ignoredPrefixes = thumbnailCache ? [thumbnailCache.cacheDir] : [];
    this._watcher = new FolderWatcher(() => this.refreshMedia(), 600, ignoredPrefixes);
    this._watcher.watch(this._currentFolder);

    // Listen for panel disposal
    this._panel.onDidDispose(() => this.dispose(), null, this._disposables);

    // Notify webview of visibility changes so it can trim off-tab memory
    this._panel.onDidChangeViewState(
      (e) => {
        if (!this._disposed) {
          this._panel.webview.postMessage({
            type: 'visibilityChanged',
            visible: e.webviewPanel.visible,
          } satisfies ExtensionToWebviewMessage);
        }
      },
      null,
      this._disposables
    );

    // Handle incoming messages
    this._panel.webview.onDidReceiveMessage(
      (message: WebviewToExtensionMessage) => this._handleMessage(message),
      null,
      this._disposables
    );
  }

  private _updateTitle() {
    const folderName = path.basename(this._currentFolder) || this._currentFolder;
    this._panel.title = `Media: ${folderName}`;
  }

  private _updateWebviewRoots(folderPath: string) {
    try {
      const currentRoots = this._panel.webview.options.localResourceRoots || [];
      const normalizedFolder = path.normalize(folderPath).toLowerCase();

      const alreadyCovered = currentRoots.some((rootUri) => {
        const rootFs = path.normalize(rootUri.fsPath).toLowerCase();
        const rootWithSep = rootFs.endsWith(path.sep) ? rootFs : rootFs + path.sep;
        return normalizedFolder === rootFs || normalizedFolder.startsWith(rootWithSep);
      });

      if (alreadyCovered) {
        return;
      }

      const folderUri = vscode.Uri.file(folderPath);
      const parsed = path.parse(folderPath);
      const driveRoot = parsed.root ? vscode.Uri.file(parsed.root) : folderUri;
      const newRoots =
        normalizePathKey(folderUri.fsPath) === normalizePathKey(driveRoot.fsPath)
          ? [folderUri]
          : [folderUri, driveRoot];

      this._panel.webview.options = {
        enableScripts: true,
        localResourceRoots: [...currentRoots, ...newRoots],
      };
    } catch (err) {
      console.error('Failed to update webview localResourceRoots:', err);
    }
  }

  public setFolder(folderPath: string) {
    if (this._disposed) return;
    this._currentFolder = folderPath;
    this._updateTitle();
    this._watcher.watch(folderPath);
    this._updateWebviewRoots(folderPath);

    vscode.window.setStatusBarMessage(`$(folder) Media Browser: ${path.basename(folderPath)}`, 2500);
    void this.refreshMedia(true);
  }

  public notifyCacheCleared() {
    if (!this._disposed) {
      this._panel.webview.postMessage({ type: 'cacheCleared' } satisfies ExtensionToWebviewMessage);
    }
  }

  public async refreshMedia(isExplicitRoot = false) {
    if (this._disposed) return;

    // Preserve explicit root intent if a watcher event interrupts an in-flight root scan
    this._pendingExplicitRoot = this._pendingExplicitRoot || isExplicitRoot;

    if (this._activeScanSignal) {
      this._activeScanSignal.aborted = true;
    }

    const scanId = ++this._scanGeneration;
    const signal = { aborted: false };
    this._activeScanSignal = signal;

    try {
      const { items, subfolders, stats } = await scanFolder(
        this._currentFolder,
        this._recursive,
        this._panel.webview,
        {
          thumbnailCache: this._thumbnailCache,
          signal,
          onProgress: (count) => {
            if (!signal.aborted && !this._disposed && scanId === this._scanGeneration) {
              this._panel.webview.postMessage({
                type: 'scanProgress',
                scanId,
                count,
              } satisfies ExtensionToWebviewMessage);
            }
          },
        }
      );

      if (signal.aborted || this._disposed || scanId !== this._scanGeneration) {
        return;
      }

      const resolvedExplicitRoot = this._pendingExplicitRoot;
      this._pendingExplicitRoot = false;

      const workspaceFolders = (vscode.workspace.workspaceFolders || []).map((wf) => ({
        name: wf.name,
        path: wf.uri.fsPath,
      }));

      const msg: ExtensionToWebviewMessage = {
        type: 'scanResult',
        scanId,
        folder: this._currentFolder,
        folderName: path.basename(this._currentFolder) || this._currentFolder,
        items,
        subfolders,
        stats,
        workspaceFolders,
        isExplicitRoot: resolvedExplicitRoot,
        recursive: this._recursive,
        defaultConfig: this._defaultConfig,
      };

      this._panel.webview.postMessage(msg);
    } catch (err: any) {
      if (!signal.aborted && !this._disposed && scanId === this._scanGeneration) {
        this._pendingExplicitRoot = false;
        this._panel.webview.postMessage({
          type: 'error',
          message: `Failed to scan directory: ${err?.message || String(err)}`,
        });
      }
    }
  }

  private async _handleMessage(message: WebviewToExtensionMessage) {
    switch (message.type) {
      case 'ready': {
        await this.refreshMedia(true);
        break;
      }
      case 'scanFolder': {
        const folderChanged = Boolean(
          message.folderPath &&
            normalizePathKey(message.folderPath) !== normalizePathKey(this._currentFolder)
        );
        if (folderChanged && message.folderPath) {
          this._currentFolder = message.folderPath;
          this._updateTitle();
          this._watcher.watch(this._currentFolder);
          this._updateWebviewRoots(this._currentFolder);
        }
        if (typeof message.recursive === 'boolean') {
          this._recursive = message.recursive;
        }
        await this.refreshMedia(message.navigationMode === 'root');
        break;
      }
      case 'selectFolder': {
        try {
          const selected = await selectFolderDialog(this._currentFolder);
          if (selected) {
            this.setFolder(selected);
          }
        } catch (err: any) {
          vscode.window.showErrorMessage(`Failed to select folder: ${err?.message || err}`);
        }
        break;
      }
      case 'openFile': {
        await openFileInEditor(message.path);
        break;
      }
      case 'revealInExplorer': {
        await revealInExplorer(message.path);
        break;
      }
      case 'revealInOS': {
        await revealInOS(message.path);
        break;
      }
      case 'copyToClipboard': {
        await copyTextToClipboard(message.text, message.message);
        break;
      }
      case 'deleteFile': {
        const deleted = await deleteFileToTrash(message.path);
        if (deleted) {
          await this.refreshMedia();
        }
        break;
      }
      case 'renameFile': {
        const renamed = await renameFile(message.path, message.newName);
        if (renamed) {
          await this.refreshMedia();
        }
        break;
      }
      case 'getSubfolders': {
        const subfolders = await getDirectSubfolders(message.folderPath);
        if (this._disposed) return;
        this._panel.webview.postMessage({
          type: 'subfoldersResult',
          parentPath: message.folderPath,
          subfolders,
        });
        break;
      }
      case 'getSvgContent': {
        const content = await readSvgContent(message.path);
        if (this._disposed) return;
        this._panel.webview.postMessage({
          type: 'svgContent',
          path: message.path,
          content,
        });
        break;
      }
      case 'storeThumbnail': {
        if (this._thumbnailCache && message.webpBase64) {
          const buffer = Buffer.from(message.webpBase64, 'base64');
          await this._thumbnailCache.put(
            message.path,
            message.size,
            message.mtime,
            message.width,
            message.height,
            buffer
          );
        }
        break;
      }
      case 'invalidateThumbnail': {
        this._thumbnailCache?.invalidate(message.path, message.size, message.mtime);
        break;
      }
      case 'readImageFallback': {
        try {
          const stat = await fs.promises.stat(message.path);
          if (this._disposed) return;
          if (stat.size > MAX_FALLBACK_READ_BYTES) {
            this._panel.webview.postMessage({
              type: 'imageFallbackData',
              requestId: message.requestId,
              mimeType: getMimeType(message.path),
              error: 'File exceeds fallback size cap',
            } satisfies ExtensionToWebviewMessage);
            break;
          }
          const buf = await fs.promises.readFile(message.path);
          if (this._disposed) return;
          this._panel.webview.postMessage({
            type: 'imageFallbackData',
            requestId: message.requestId,
            mimeType: getMimeType(message.path),
            base64: buf.toString('base64'),
          } satisfies ExtensionToWebviewMessage);
        } catch (err: any) {
          if (this._disposed) return;
          this._panel.webview.postMessage({
            type: 'imageFallbackData',
            requestId: message.requestId,
            mimeType: getMimeType(message.path),
            error: err?.message || String(err),
          } satisfies ExtensionToWebviewMessage);
        }
        break;
      }
    }
  }

  public dispose() {
    this._disposed = true;
    if (this._activeScanSignal) {
      this._activeScanSignal.aborted = true;
    }
    MediaBrowserPanel.currentPanel = undefined;
    this._watcher.dispose();
    this._panel.dispose();

    while (this._disposables.length) {
      const x = this._disposables.pop();
      if (x) x.dispose();
    }
  }
}
