import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { IGNORED_DIRS, getMediaType } from './mediaUtils';

export class MediaFolderTreeItem extends vscode.TreeItem {
  constructor(
    public readonly label: string,
    public readonly collapsibleState: vscode.TreeItemCollapsibleState,
    public readonly folderPath?: string,
    public readonly isAction: boolean = false,
    public readonly commandId?: string,
    public readonly mediaCount?: number
  ) {
    super(label, collapsibleState);

    if (isAction && commandId) {
      this.command = {
        command: commandId,
        title: label,
      };
      if (commandId === 'mediaBrowser.open') {
        this.iconPath = new vscode.ThemeIcon('folder-library');
      } else if (commandId === 'mediaBrowser.openFolder') {
        this.iconPath = new vscode.ThemeIcon('folder-opened');
      }
    } else if (folderPath) {
      this.resourceUri = vscode.Uri.file(folderPath);
      this.tooltip = folderPath;
      this.description = mediaCount !== undefined ? `${mediaCount} files` : undefined;
      this.iconPath = new vscode.ThemeIcon('folder');
      this.command = {
        command: 'mediaBrowser.openFromContextMenu',
        title: 'Open in Media Browser',
        arguments: [vscode.Uri.file(folderPath)],
      };
      this.contextValue = 'mediaFolder';
    }
  }
}

export class MediaTreeProvider implements vscode.TreeDataProvider<MediaFolderTreeItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<MediaFolderTreeItem | undefined | null | void> =
    new vscode.EventEmitter<MediaFolderTreeItem | undefined | null | void>();
  readonly onDidChangeTreeData: vscode.Event<MediaFolderTreeItem | undefined | null | void> =
    this._onDidChangeTreeData.event;

  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  getTreeItem(element: MediaFolderTreeItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: MediaFolderTreeItem): Promise<MediaFolderTreeItem[]> {
    if (!element) {
      const items: MediaFolderTreeItem[] = [];

      // 1. Quick Actions
      items.push(
        new MediaFolderTreeItem(
          'Open Workspace Media',
          vscode.TreeItemCollapsibleState.None,
          undefined,
          true,
          'mediaBrowser.open'
        )
      );

      items.push(
        new MediaFolderTreeItem(
          'Browse Any Folder...',
          vscode.TreeItemCollapsibleState.None,
          undefined,
          true,
          'mediaBrowser.openFolder'
        )
      );

      // 2. Workspace root folders & detected asset directories
      const workspaceFolders = vscode.workspace.workspaceFolders;
      if (workspaceFolders && workspaceFolders.length > 0) {
        for (const wf of workspaceFolders) {
          const rootPath = wf.uri.fsPath;
          const rootCount = await this.countMediaInFolder(rootPath, false);

          const rootItem = new MediaFolderTreeItem(
            wf.name,
            vscode.TreeItemCollapsibleState.Expanded,
            rootPath,
            false,
            undefined,
            rootCount
          );
          items.push(rootItem);
        }
      }

      return items;
    }

    // Children of a folder
    if (element.folderPath) {
      try {
        const entries = await fs.promises.readdir(element.folderPath, { withFileTypes: true });
        const children: MediaFolderTreeItem[] = [];

        for (const entry of entries) {
          if (entry.isDirectory()) {
            if (IGNORED_DIRS.has(entry.name) || entry.name.startsWith('.')) {
              continue;
            }
            const subPath = path.join(element.folderPath, entry.name);
            const mediaCount = await this.countMediaInFolder(subPath, false);

            children.push(
              new MediaFolderTreeItem(
                entry.name,
                vscode.TreeItemCollapsibleState.Collapsed,
                subPath,
                false,
                undefined,
                mediaCount
              )
            );
          }
        }

        return children;
      } catch (e) {
        console.error('Error reading subfolders in tree', e);
        return [];
      }
    }

    return [];
  }

  private async countMediaInFolder(folderPath: string, recursive: boolean): Promise<number> {
    try {
      const entries = await fs.promises.readdir(folderPath, { withFileTypes: true });
      let count = 0;
      for (const entry of entries) {
        if (entry.isFile()) {
          if (getMediaType(entry.name)) {
            count++;
          }
        } else if (recursive && entry.isDirectory() && !IGNORED_DIRS.has(entry.name) && !entry.name.startsWith('.')) {
          count += await this.countMediaInFolder(path.join(folderPath, entry.name), true);
        }
      }
      return count;
    } catch {
      return 0;
    }
  }
}

