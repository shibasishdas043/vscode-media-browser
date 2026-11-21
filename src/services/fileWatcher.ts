import * as vscode from 'vscode';

export class FolderWatcher implements vscode.Disposable {
  private _watcher: vscode.FileSystemWatcher | undefined;
  private _timer: NodeJS.Timeout | undefined;
  private _disposables: vscode.Disposable[] = [];

  constructor(
    private readonly onFolderChanged: () => void,
    private readonly debounceMs = 300
  ) {}

  public watch(folderPath: string) {
    this.dispose();

    try {
      const pattern = new vscode.RelativePattern(folderPath, '**/*');
      this._watcher = vscode.workspace.createFileSystemWatcher(pattern);

      const trigger = () => {
        if (this._timer) {
          clearTimeout(this._timer);
        }
        this._timer = setTimeout(() => {
          this.onFolderChanged();
        }, this.debounceMs);
      };

      this._disposables.push(
        this._watcher.onDidCreate(trigger),
        this._watcher.onDidChange(trigger),
        this._watcher.onDidDelete(trigger)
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

