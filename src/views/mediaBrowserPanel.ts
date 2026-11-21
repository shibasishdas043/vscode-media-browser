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
import { getWebviewHtml } from './webviewHtml';
import { ExtensionToWebviewMessage, WebviewToExtensionMessage } from '../types';

export class MediaBrowserPanel {
  public static currentPanel: MediaBrowserPanel | undefined;
  public static readonly viewType = 'mediaBrowser';

  private readonly _panel: vscode.WebviewPanel;
  private readonly _extensionUri: vscode.Uri;
  private _disposables: vscode.Disposable[] = [];
  private _currentFolder: string;
  private _recursive: boolean = false;
  private _watcher: FolderWatcher;

  public static createOrShow(extensionUri: vscode.Uri, initialFolder?: string) {
    const column = vscode.window.activeTextEditor
      ? vscode.window.activeTextEditor.viewColumn
      : undefined;

    const targetFolder = initialFolder || MediaBrowserPanel.getDefaultFolder();

    if (MediaBrowserPanel.currentPanel) {
      MediaBrowserPanel.currentPanel._panel.reveal(column);
      if (initialFolder && initialFolder !== MediaBrowserPanel.currentPanel._currentFolder) {
        MediaBrowserPanel.currentPanel.setFolder(initialFolder);
      }
      return;
    }

    const panel = vscode.window.createWebviewPanel(
      MediaBrowserPanel.viewType,
      'Media Browser',
      column || vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [
          extensionUri,
          ...(vscode.workspace.workspaceFolders || []).map((wf) => wf.uri),
          vscode.Uri.file(targetFolder),
          vscode.Uri.file(path.parse(targetFolder).root),
        ],
      }
    );

    MediaBrowserPanel.currentPanel = new MediaBrowserPanel(panel, extensionUri, targetFolder);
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
    initialFolder: string
  ) {
    this._panel = panel;
    this._extensionUri = extensionUri;
    this._currentFolder = initialFolder;

    const config = vscode.workspace.getConfiguration('mediaBrowser');
    this._recursive = config.get<boolean>('includeSubfoldersByDefault', false);

    this._updateTitle();
    this._panel.iconPath = vscode.Uri.joinPath(this._extensionUri, 'resources', 'media-icon.svg');

    // Set webview HTML content
    this._panel.webview.html = getWebviewHtml(this._panel.webview, this._extensionUri);

    // Setup folder file watcher
    this._watcher = new FolderWatcher(() => this.refreshMedia());
    this._watcher.watch(this._currentFolder);

    // Listen for panel disposal
    this._panel.onDidDispose(() => this.dispose(), null, this._disposables);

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

  public setFolder(folderPath: string) {
    this._currentFolder = folderPath;
    this._updateTitle();
    this._watcher.watch(folderPath);
    this.refreshMedia();
  }

  public async refreshMedia() {
    try {
      const { items, subfolders, stats } = await scanFolder(
        this._currentFolder,
        this._recursive,
        this._panel.webview
      );

      const workspaceFolders = (vscode.workspace.workspaceFolders || []).map((wf) => ({
        name: wf.name,
        path: wf.uri.fsPath,
      }));

      const msg: ExtensionToWebviewMessage = {
        type: 'scanResult',
        folder: this._currentFolder,
        folderName: path.basename(this._currentFolder) || this._currentFolder,
        items,
        subfolders,
        stats,
        workspaceFolders,
      };

      this._panel.webview.postMessage(msg);
    } catch (err: any) {
      this._panel.webview.postMessage({
        type: 'error',
        message: `Failed to scan directory: ${err?.message || String(err)}`,
      });
    }
  }

  private async _handleMessage(message: WebviewToExtensionMessage) {
    switch (message.type) {
      case 'ready': {
        await this.refreshMedia();
        break;
      }
      case 'scanFolder': {
        if (message.folderPath && message.folderPath !== this._currentFolder) {
          this._currentFolder = message.folderPath;
          this._updateTitle();
          this._watcher.watch(this._currentFolder);
        }
        if (typeof message.recursive === 'boolean') {
          this._recursive = message.recursive;
        }
        await this.refreshMedia();
        break;
      }
      case 'selectFolder': {
        const selected = await selectFolderDialog(this._currentFolder);
        if (selected) {
          this.setFolder(selected);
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
        this._panel.webview.postMessage({
          type: 'subfoldersResult',
          parentPath: message.folderPath,
          subfolders,
        });
        break;
      }
      case 'getSvgContent': {
        const content = await readSvgContent(message.path);
        this._panel.webview.postMessage({
          type: 'svgContent',
          path: message.path,
          content,
        });
        break;
      }
    }
  }

  public dispose() {
    MediaBrowserPanel.currentPanel = undefined;
    this._watcher.dispose();
    this._panel.dispose();

    while (this._disposables.length) {
      const x = this._disposables.pop();
      if (x) x.dispose();
    }
  }
}

