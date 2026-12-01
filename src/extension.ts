import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { MediaBrowserPanel } from './views/mediaBrowserPanel';
import { ThumbnailCacheService } from './services/thumbnailCache';

let sharedThumbnailCache: ThumbnailCacheService | undefined;

export function activate(context: vscode.ExtensionContext) {
  console.log('Media Browser extension is now active!');

  const storagePath = context.globalStorageUri?.fsPath;
  if (storagePath) {
    sharedThumbnailCache = new ThumbnailCacheService(storagePath);
    void sharedThumbnailCache.ensureInitialized();
    context.subscriptions.push(sharedThumbnailCache);
  }

  // Command: Open workspace media in new tab
  const openCmd = vscode.commands.registerCommand('mediaBrowser.open', () => {
    MediaBrowserPanel.createOrShow(context.extensionUri, undefined, sharedThumbnailCache);
  });

  // Command: Browse specific folder via dialog
  const openFolderCmd = vscode.commands.registerCommand('mediaBrowser.openFolder', async () => {
    const uris = await vscode.window.showOpenDialog({
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: false,
      openLabel: 'Open Folder in Media Browser',
    });

    if (uris && uris.length > 0) {
      MediaBrowserPanel.createOrShow(context.extensionUri, uris[0].fsPath, sharedThumbnailCache);
    }
  });

  // Command: Open from explorer context menu (folder or file)
  const openFromContextMenuCmd = vscode.commands.registerCommand(
    'mediaBrowser.openFromContextMenu',
    async (uri?: vscode.Uri) => {
      let targetPath: string | undefined;

      if (uri && uri.fsPath) {
        try {
          const stat = await fs.promises.stat(uri.fsPath);
          if (stat.isDirectory()) {
            targetPath = uri.fsPath;
          } else {
            targetPath = path.dirname(uri.fsPath);
          }
        } catch {
          targetPath = uri.fsPath;
        }
      }

      MediaBrowserPanel.createOrShow(context.extensionUri, targetPath, sharedThumbnailCache);
    }
  );

  // Command: Refresh active media browser
  const refreshCmd = vscode.commands.registerCommand('mediaBrowser.refresh', () => {
    if (MediaBrowserPanel.currentPanel) {
      MediaBrowserPanel.currentPanel.refreshMedia();
    }
  });

  // Command: Clear persistent thumbnail cache
  const clearCacheCmd = vscode.commands.registerCommand('mediaBrowser.clearCache', async () => {
    if (sharedThumbnailCache) {
      await sharedThumbnailCache.clear();
      if (MediaBrowserPanel.currentPanel) {
        MediaBrowserPanel.currentPanel.notifyCacheCleared();
        await MediaBrowserPanel.currentPanel.refreshMedia();
      }
      vscode.window.setStatusBarMessage('$(check) Media Browser thumbnail cache cleared', 2500);
    }
  });

  // Persistent Status Bar Item for instant 1-click access
  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = 'mediaBrowser.open';
  statusBarItem.text = '$(file-media) Media';
  statusBarItem.tooltip = 'Open Media Browser in Tab';
  statusBarItem.show();

  context.subscriptions.push(
    openCmd,
    openFolderCmd,
    openFromContextMenuCmd,
    refreshCmd,
    clearCacheCmd,
    statusBarItem
  );
}

export function deactivate() {
  if (MediaBrowserPanel.currentPanel) {
    MediaBrowserPanel.currentPanel.dispose();
  }
}

// Re-export all decoupled modules for external extensions, test suites, and scalability
export * from './constants/mediaExtensions';
export * from './utils/formatters';
export * from './services/mediaClassifier';
export * from './services/fileScanner';
export * from './services/fileOperations';
export * from './services/fileWatcher';
export * from './services/thumbnailCache';
export * from './views/mediaBrowserPanel';
export * from './types';
