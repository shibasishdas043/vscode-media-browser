import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { MediaBrowserPanel } from './views/mediaBrowserPanel';
import { MediaTreeProvider } from './views/mediaTreeProvider';

export function activate(context: vscode.ExtensionContext) {
  console.log('Media Browser extension is now active!');

  // Register Tree View in Activity Bar
  const treeDataProvider = new MediaTreeProvider();
  const treeView = vscode.window.createTreeView('mediaBrowser.foldersView', {
    treeDataProvider,
  });

  let isHandlingVisibility = false;

  const handleActivityBarClick = () => {
    if (isHandlingVisibility) return;
    isHandlingVisibility = true;

    // 1. Immediately request sidebar closure & editor focus on tick 0
    vscode.commands.executeCommand('workbench.action.closeSidebar');
    vscode.commands.executeCommand('workbench.action.focusActiveEditorGroup');

    // 2. Open or reveal Media Browser in the editor area
    MediaBrowserPanel.createOrShow(context.extensionUri);

    setTimeout(() => {
      isHandlingVisibility = false;
    }, 200);
  };

  // If already open or restored on startup, dismiss sidebar & open tab
  if (treeView.visible) {
    handleActivityBarClick();
  }

  // When the user clicks the Media Browser icon in the Activity Bar,
  // directly open the Media Browser in a new editor tab and dismiss the sidebar
  treeView.onDidChangeVisibility((e) => {
    if (e.visible) {
      handleActivityBarClick();
    }
  });

  // Command: Open workspace media
  const openCmd = vscode.commands.registerCommand('mediaBrowser.open', () => {
    MediaBrowserPanel.createOrShow(context.extensionUri);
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
      MediaBrowserPanel.createOrShow(context.extensionUri, uris[0].fsPath);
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

      MediaBrowserPanel.createOrShow(context.extensionUri, targetPath);
    }
  );

  // Command: Refresh active media browser
  const refreshCmd = vscode.commands.registerCommand('mediaBrowser.refresh', () => {
    treeDataProvider.refresh();
    if (MediaBrowserPanel.currentPanel) {
      MediaBrowserPanel.currentPanel.refreshMedia();
    }
  });

  // Status Bar Item for 1-click access
  const statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  statusBarItem.command = 'mediaBrowser.open';
  statusBarItem.text = '$(file-media) Media';
  statusBarItem.tooltip = 'Open Media Browser';
  statusBarItem.show();

  context.subscriptions.push(
    treeView,
    openCmd,
    openFolderCmd,
    openFromContextMenuCmd,
    refreshCmd,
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
export * from './views/mediaBrowserPanel';
export * from './views/mediaTreeProvider';
export * from './types';
