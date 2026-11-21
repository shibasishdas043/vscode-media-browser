import * as vscode from 'vscode';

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
        this.iconPath = new vscode.ThemeIcon('browser');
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
      return [
        new MediaFolderTreeItem(
          'Open Media Browser in Tab',
          vscode.TreeItemCollapsibleState.None,
          undefined,
          true,
          'mediaBrowser.open'
        ),
        new MediaFolderTreeItem(
          'Browse Any Folder...',
          vscode.TreeItemCollapsibleState.None,
          undefined,
          true,
          'mediaBrowser.openFolder'
        ),
      ];
    }
    return [];
  }
}
