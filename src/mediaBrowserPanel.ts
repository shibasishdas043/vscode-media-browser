import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { getDirectSubfolders, scanFolder } from './mediaUtils';
import { ExtensionToWebviewMessage, WebviewToExtensionMessage } from './types';

export class MediaBrowserPanel {
  public static currentPanel: MediaBrowserPanel | undefined;
  public static readonly viewType = 'mediaBrowser';

  private readonly _panel: vscode.WebviewPanel;
  private readonly _extensionUri: vscode.Uri;
  private _disposables: vscode.Disposable[] = [];
  private _currentFolder: string;
  private _recursive: boolean = false;
  private _fileWatcher: vscode.FileSystemWatcher | undefined;
  private _debounceTimer: NodeJS.Timeout | undefined;

  public static createOrShow(extensionUri: vscode.Uri, initialFolder?: string) {
    const column = vscode.window.activeTextEditor
      ? vscode.window.activeTextEditor.viewColumn
      : undefined;

    const targetFolder = initialFolder || MediaBrowserPanel.getDefaultFolder();

    // If we already have a panel, show it and navigate if needed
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
          // Allow root drives on Windows/Mac/Linux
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

    // Set the webview's initial html content
    this._panel.webview.html = this._getHtmlForWebview(this._panel.webview);

    // Setup file watcher for the folder
    this._setupFileWatcher(this._currentFolder);

    // Listen for when the panel is disposed
    this._panel.onDidDispose(() => this.dispose(), null, this._disposables);

    // Handle messages from the webview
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
    this._setupFileWatcher(folderPath);
    this.refreshMedia();
  }

  private _setupFileWatcher(folderPath: string) {
    if (this._fileWatcher) {
      this._fileWatcher.dispose();
      this._fileWatcher = undefined;
    }

    try {
      const pattern = new vscode.RelativePattern(folderPath, '**/*');
      this._fileWatcher = vscode.workspace.createFileSystemWatcher(pattern);

      const triggerRefresh = () => {
        if (this._debounceTimer) {
          clearTimeout(this._debounceTimer);
        }
        this._debounceTimer = setTimeout(() => {
          this.refreshMedia();
        }, 300);
      };

      this._fileWatcher.onDidCreate(triggerRefresh, null, this._disposables);
      this._fileWatcher.onDidChange(triggerRefresh, null, this._disposables);
      this._fileWatcher.onDidDelete(triggerRefresh, null, this._disposables);
    } catch (e) {
      console.warn('Could not setup file watcher for', folderPath, e);
    }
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

      this._postMessage(msg);
    } catch (err: any) {
      this._postMessage({
        type: 'error',
        message: `Failed to scan directory: ${err?.message || String(err)}`,
      });
    }
  }

  private _postMessage(message: ExtensionToWebviewMessage) {
    this._panel.webview.postMessage(message);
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
          this._setupFileWatcher(this._currentFolder);
        }
        if (typeof message.recursive === 'boolean') {
          this._recursive = message.recursive;
        }
        await this.refreshMedia();
        break;
      }
      case 'selectFolder': {
        const uris = await vscode.window.showOpenDialog({
          canSelectFiles: false,
          canSelectFolders: true,
          canSelectMany: false,
          openLabel: 'Browse Media',
          defaultUri: vscode.Uri.file(this._currentFolder),
        });
        if (uris && uris.length > 0) {
          this.setFolder(uris[0].fsPath);
        }
        break;
      }
      case 'openFile': {
        try {
          const uri = vscode.Uri.file(message.path);
          await vscode.commands.executeCommand('vscode.open', uri);
        } catch (err: any) {
          vscode.window.showErrorMessage(`Failed to open file: ${err?.message || err}`);
        }
        break;
      }
      case 'revealInExplorer': {
        try {
          const uri = vscode.Uri.file(message.path);
          await vscode.commands.executeCommand('revealInExplorer', uri);
        } catch (err: any) {
          vscode.window.showErrorMessage(`Failed to reveal file: ${err?.message || err}`);
        }
        break;
      }
      case 'revealInOS': {
        try {
          const uri = vscode.Uri.file(message.path);
          await vscode.commands.executeCommand('revealFileInOS', uri);
        } catch (err: any) {
          vscode.window.showErrorMessage(`Failed to reveal in OS: ${err?.message || err}`);
        }
        break;
      }
      case 'copyToClipboard': {
        await vscode.env.clipboard.writeText(message.text);
        if (message.message) {
          vscode.window.setStatusBarMessage(`$(check) ${message.message}`, 2500);
        }
        break;
      }
      case 'deleteFile': {
        const fileName = path.basename(message.path);
        const confirm = await vscode.window.showWarningMessage(
          `Are you sure you want to move "${fileName}" to Trash?`,
          { modal: true },
          'Move to Trash'
        );
        if (confirm === 'Move to Trash') {
          try {
            await vscode.workspace.fs.delete(vscode.Uri.file(message.path), { useTrash: true });
            vscode.window.setStatusBarMessage(`$(trash) Deleted ${fileName}`, 2500);
            await this.refreshMedia();
          } catch (err: any) {
            vscode.window.showErrorMessage(`Could not delete file: ${err?.message || err}`);
          }
        }
        break;
      }
      case 'renameFile': {
        try {
          const oldUri = vscode.Uri.file(message.path);
          const dir = path.dirname(message.path);
          const newUri = vscode.Uri.file(path.join(dir, message.newName));
          await vscode.workspace.fs.rename(oldUri, newUri, { overwrite: false });
          vscode.window.setStatusBarMessage(`$(check) Renamed to ${message.newName}`, 2500);
          await this.refreshMedia();
        } catch (err: any) {
          vscode.window.showErrorMessage(`Failed to rename file: ${err?.message || err}`);
        }
        break;
      }
      case 'getSubfolders': {
        const subfolders = await getDirectSubfolders(message.folderPath);
        this._postMessage({
          type: 'subfoldersResult',
          parentPath: message.folderPath,
          subfolders,
        });
        break;
      }
      case 'getSvgContent': {
        try {
          const content = await fs.promises.readFile(message.path, 'utf8');
          this._postMessage({
            type: 'svgContent',
            path: message.path,
            content,
          });
        } catch (err: any) {
          vscode.window.showErrorMessage(`Failed to read SVG: ${err?.message || err}`);
        }
        break;
      }
    }
  }

  public dispose() {
    MediaBrowserPanel.currentPanel = undefined;

    if (this._fileWatcher) {
      this._fileWatcher.dispose();
    }
    if (this._debounceTimer) {
      clearTimeout(this._debounceTimer);
    }

    this._panel.dispose();

    while (this._disposables.length) {
      const x = this._disposables.pop();
      if (x) {
        x.dispose();
      }
    }
  }

  private _getHtmlForWebview(webview: vscode.Webview): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this._extensionUri, 'dist', 'webview.js')
    );
    const cssUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this._extensionUri, 'dist', 'webview.css')
    );

    const nonce = getNonce();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} https: http: data: blob:; media-src ${webview.cspSource} https: http: data: blob:; font-src ${webview.cspSource} https: http: data:; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <title>Media Browser</title>
  <link rel="stylesheet" href="${cssUri}" />
</head>
<body>
  <div id="root"></div>
  <script nonce="${nonce}" src="${scriptUri}"></script>
</body>
</html>`;
  }
}

function getNonce() {
  let text = '';
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length));
  }
  return text;
}

