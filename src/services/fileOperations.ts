import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';

export async function openFileInEditor(filePath: string): Promise<void> {
  try {
    const uri = vscode.Uri.file(filePath);
    await vscode.commands.executeCommand('vscode.open', uri);
  } catch (err: any) {
    vscode.window.showErrorMessage(`Failed to open file: ${err?.message || err}`);
  }
}

export async function revealInExplorer(filePath: string): Promise<void> {
  try {
    const uri = vscode.Uri.file(filePath);
    await vscode.commands.executeCommand('revealInExplorer', uri);
  } catch (err: any) {
    vscode.window.showErrorMessage(`Failed to reveal file: ${err?.message || err}`);
  }
}

export async function revealInOS(filePath: string): Promise<void> {
  try {
    const uri = vscode.Uri.file(filePath);
    await vscode.commands.executeCommand('revealFileInOS', uri);
  } catch {
    // Fallback for browser-based, cloud, or fork IDEs without native OS windowing
    try {
      const uri = vscode.Uri.file(filePath);
      await vscode.commands.executeCommand('revealInExplorer', uri);
    } catch (err: any) {
      vscode.window.showErrorMessage(`Failed to reveal file: ${err?.message || err}`);
    }
  }
}

export async function copyTextToClipboard(text: string, statusMessage?: string): Promise<void> {
  await vscode.env.clipboard.writeText(text);
  if (statusMessage) {
    vscode.window.setStatusBarMessage(`$(check) ${statusMessage}`, 2500);
  }
}

export async function deleteFileToTrash(filePath: string): Promise<boolean> {
  const fileName = path.basename(filePath);
  const confirm = await vscode.window.showWarningMessage(
    `Are you sure you want to move "${fileName}" to Trash?`,
    { modal: true },
    'Move to Trash'
  );

  if (confirm === 'Move to Trash') {
    try {
      await vscode.workspace.fs.delete(vscode.Uri.file(filePath), { useTrash: true });
      vscode.window.setStatusBarMessage(`$(trash) Moved ${fileName} to Trash`, 2500);
      return true;
    } catch (err: any) {
      vscode.window.showErrorMessage(`Could not delete file: ${err?.message || err}`);
      return false;
    }
  }
  return false;
}

export async function renameFile(filePath: string, newName: string): Promise<boolean> {
  const trimmed = (newName || '').trim();
  if (!trimmed || trimmed === '.' || trimmed === '..' || /[\\/]/.test(trimmed)) {
    vscode.window.showErrorMessage(`Invalid file name: "${newName}"`);
    return false;
  }

  try {
    const oldUri = vscode.Uri.file(filePath);
    const dir = path.dirname(filePath);
    const newUri = vscode.Uri.file(path.join(dir, trimmed));
    await vscode.workspace.fs.rename(oldUri, newUri, { overwrite: false });
    vscode.window.setStatusBarMessage(`$(check) Renamed to ${trimmed}`, 2500);
    return true;
  } catch (err: any) {
    vscode.window.showErrorMessage(`Failed to rename file: ${err?.message || err}`);
    return false;
  }
}

export async function readSvgContent(filePath: string): Promise<string> {
  try {
    return await fs.promises.readFile(filePath, 'utf8');
  } catch (err: any) {
    vscode.window.showErrorMessage(`Failed to read SVG file: ${err?.message || err}`);
    return '';
  }
}

export async function selectFolderDialog(defaultFolder?: string): Promise<string | undefined> {
  try {
    let defaultUri: vscode.Uri | undefined;
    if (defaultFolder && typeof defaultFolder === 'string' && defaultFolder.trim().length > 0) {
      try {
        if (fs.existsSync(defaultFolder)) {
          defaultUri = vscode.Uri.file(defaultFolder);
        }
      } catch {
        defaultUri = undefined;
      }
    }

    if (!defaultUri && vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length > 0) {
      defaultUri = vscode.workspace.workspaceFolders[0].uri;
    }

    const uris = await vscode.window.showOpenDialog({
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: false,
      openLabel: 'Select Folder',
      title: 'Select Folder to Browse Media',
      defaultUri,
    });

    if (uris && uris.length > 0) {
      return uris[0].fsPath;
    }
    return undefined;
  } catch (err: any) {
    vscode.window.showErrorMessage(`Failed to open folder picker: ${err?.message || err}`);
    return undefined;
  }
}

