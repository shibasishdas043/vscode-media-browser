import * as vscode from 'vscode';

export function getWebviewHtml(webview: vscode.Webview, extensionUri: vscode.Uri): string {
  const version = Date.now();
  const scriptUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'dist', 'webview.js')
  );
  const cssUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'dist', 'webview.css')
  );
  const workerUri = webview.asWebviewUri(
    vscode.Uri.joinPath(extensionUri, 'dist', 'thumbnailWorker.js')
  );

  const nonce = generateNonce();

  // Multi-IDE and Fork compatible CSP:
  // Supports standard VS Code, Google Antigravity, Cursor, Windsurf, VSCodium, Theia, Code-Server, and future forks
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="dark">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} https: http: data: blob: vscode-file: vscode-resource:; media-src ${webview.cspSource} https: http: data: blob: vscode-file: vscode-resource:; font-src ${webview.cspSource} https: http: data: vscode-file:; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}' ${webview.cspSource}; worker-src blob: ${webview.cspSource}; connect-src ${webview.cspSource} https: http: blob: data:;">
  <title>Media Browser</title>
  <link rel="stylesheet" href="${cssUri}?v=${version}" />
</head>
<body>
  <div id="root" data-worker-uri="${workerUri}?v=${version}"></div>
  <script nonce="${nonce}" src="${scriptUri}?v=${version}"></script>
</body>
</html>`;
}

function generateNonce(): string {
  let text = '';
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  for (let i = 0; i < 32; i++) {
    text += possible.charAt(Math.floor(Math.random() * possible.length));
  }
  return text;
}
