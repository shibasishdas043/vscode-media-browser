const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

/**
 * Removes stale `.vsix` archives from `rootDir`, preserving only `keepFile`.
 *
 * @param {string} rootDir
 * @param {string} keepFile
 * @returns {string[]} Removed filenames
 */
function pruneOldVsixFiles(rootDir, keepFile) {
  const removed = [];
  for (const entry of fs.readdirSync(rootDir)) {
    if (entry.endsWith('.vsix') && entry !== keepFile) {
      fs.unlinkSync(path.join(rootDir, entry));
      removed.push(entry);
      console.log(`[Media Browser] Removed old package: ${entry}`);
    }
  }
  return removed;
}

function main() {
  const rootDir = path.resolve(__dirname, '..');
  const pkg = JSON.parse(fs.readFileSync(path.join(rootDir, 'package.json'), 'utf8'));
  const targetFile = `${pkg.name}-${pkg.version}.vsix`;

  const isWin = process.platform === 'win32';
  const cmd = isWin ? process.env.ComSpec || 'cmd.exe' : 'npx';
  const vsceArgs = ['-y', '@vscode/vsce', 'package', '--skip-license', '--no-dependencies', '-o', targetFile];
  const args = isWin ? ['/d', '/s', '/c', 'npx.cmd', ...vsceArgs] : vsceArgs;

  const result = spawnSync(cmd, args, {
    cwd: rootDir,
    stdio: 'inherit',
  });

  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }

  pruneOldVsixFiles(rootDir, targetFile);
  console.log(`[Media Browser] Latest package ready: ${targetFile}`);
}

if (require.main === module) {
  main();
}

module.exports = { pruneOldVsixFiles };
