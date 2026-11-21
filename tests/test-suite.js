const Module = require('module');
const originalRequire = Module.prototype.require;

Module.prototype.require = function (requestPath) {
  if (requestPath === 'vscode') {
    return {
      Uri: {
        file: (f) => ({ fsPath: f, toString: () => f }),
        joinPath: (base, ...args) => ({ fsPath: [base.fsPath, ...args].join('/') }),
      },
      RelativePattern: class {
        constructor(base, pat) {
          this.base = base;
          this.pattern = pat;
        }
      },
      window: {
        showOpenDialog: async () => [],
        showWarningMessage: async () => 'Cancel',
        showErrorMessage: () => {},
        setStatusBarMessage: () => ({ dispose: () => {} }),
        createStatusBarItem: () => ({ show: () => {}, dispose: () => {} }),
        registerTreeDataProvider: () => ({ dispose: () => {} }),
      },
      commands: {
        registerCommand: () => ({ dispose: () => {} }),
        executeCommand: async () => {},
      },
      workspace: {
        workspaceFolders: [],
        getConfiguration: () => ({ get: () => false }),
        createFileSystemWatcher: () => ({
          onDidCreate: () => ({ dispose: () => {} }),
          onDidChange: () => ({ dispose: () => {} }),
          onDidDelete: () => ({ dispose: () => {} }),
          dispose: () => {},
        }),
      },
      ThemeIcon: class {
        constructor(id) {
          this.id = id;
        }
      },
      TreeItem: class {
        constructor(label) {
          this.label = label;
        }
      },
      TreeItemCollapsibleState: {
        None: 0,
        Collapsed: 1,
        Expanded: 2,
      },
      EventEmitter: class {
        constructor() {
          this.event = () => {};
        }
        fire() {}
      },
      StatusBarAlignment: {
        Right: 2,
      },
    };
  }
  return originalRequire.apply(this, arguments);
};

const assert = require('assert');
const path = require('path');
const fs = require('fs');

const mockWebview = {
  asWebviewUri: (uri) => ({
    toString: () => `vscode-webview-resource://${uri.fsPath.replace(/\\/g, '/')}`,
  }),
};

const {
  MEDIA_EXTENSIONS,
  getMediaType,
  getMimeType,
  formatFileSize,
  formatDate,
  scanFolder,
  getDirectSubfolders,
  IGNORED_DIRS,
} = require('../dist/extension');

console.log('--- Starting Media Browser Test Suite ---');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.message}`);
    failed++;
  }
}

async function testAsync(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.message}`);
    failed++;
  }
}

async function run() {
  console.log('\n[1] Testing File Extension to MediaType Mapping');

  test('Image extensions match', () => {
    assert.strictEqual(getMediaType('photo.PNG'), 'image');
    assert.strictEqual(getMediaType('photo.jpg'), 'image');
    assert.strictEqual(getMediaType('photo.jpeg'), 'image');
    assert.strictEqual(getMediaType('image.webp'), 'image');
    assert.strictEqual(getMediaType('animation.gif'), 'image');
    assert.strictEqual(getMediaType('modern.avif'), 'image');
    assert.strictEqual(getMediaType('icon.ico'), 'image');
    assert.strictEqual(getMediaType('bitmap.bmp'), 'image');
  });

  test('SVG extension matches svg type', () => {
    assert.strictEqual(getMediaType('vector.svg'), 'svg');
    assert.strictEqual(getMediaType('LOGO.SVG'), 'svg');
  });

  test('Video extensions match', () => {
    assert.strictEqual(getMediaType('movie.mp4'), 'video');
    assert.strictEqual(getMediaType('clip.webm'), 'video');
    assert.strictEqual(getMediaType('recording.mov'), 'video');
    assert.strictEqual(getMediaType('film.mkv'), 'video');
  });

  test('Audio extensions match', () => {
    assert.strictEqual(getMediaType('song.mp3'), 'audio');
    assert.strictEqual(getMediaType('sound.wav'), 'audio');
    assert.strictEqual(getMediaType('lossless.flac'), 'audio');
    assert.strictEqual(getMediaType('track.m4a'), 'audio');
    assert.strictEqual(getMediaType('audio.aac'), 'audio');
  });

  test('Font extensions match', () => {
    assert.strictEqual(getMediaType('font.ttf'), 'font');
    assert.strictEqual(getMediaType('webfont.woff'), 'font');
    assert.strictEqual(getMediaType('webfont2.woff2'), 'font');
    assert.strictEqual(getMediaType('type.otf'), 'font');
  });

  test('3D extensions match', () => {
    assert.strictEqual(getMediaType('model.gltf'), '3d');
    assert.strictEqual(getMediaType('binary.glb'), '3d');
    assert.strictEqual(getMediaType('mesh.obj'), '3d');
    assert.strictEqual(getMediaType('print.stl'), '3d');
  });

  test('Non-media files return null', () => {
    assert.strictEqual(getMediaType('index.ts'), null);
    assert.strictEqual(getMediaType('package.json'), null);
    assert.strictEqual(getMediaType('README.md'), null);
    assert.strictEqual(getMediaType('run.exe'), null);
    assert.strictEqual(getMediaType('.gitignore'), null);
  });

  console.log('\n[2] Testing MIME Type Resolution');
  test('Returns accurate MIME types', () => {
    assert.strictEqual(getMimeType('image.png'), 'image/png');
    assert.strictEqual(getMimeType('logo.svg'), 'image/svg+xml');
    assert.strictEqual(getMimeType('video.mp4'), 'video/mp4');
    assert.strictEqual(getMimeType('song.mp3'), 'audio/mpeg');
    assert.strictEqual(getMimeType('sound.wav'), 'audio/wav');
    assert.strictEqual(getMimeType('font.woff2'), 'font/woff2');
    assert.strictEqual(getMimeType('mesh.glb'), 'model/gltf-binary');
    assert.strictEqual(getMimeType('unknown.xyz'), 'application/octet-stream');
  });

  console.log('\n[3] Testing File Size Formatting');
  test('Correctly formats bytes into human-readable strings', () => {
    assert.strictEqual(formatFileSize(0), '0 B');
    assert.strictEqual(formatFileSize(512), '512 B');
    assert.strictEqual(formatFileSize(1024), '1.0 KB');
    assert.strictEqual(formatFileSize(2048), '2.0 KB');
    assert.strictEqual(formatFileSize(1048576), '1.0 MB');
    assert.strictEqual(formatFileSize(5242880), '5.0 MB');
    assert.strictEqual(formatFileSize(1073741824), '1.0 GB');
  });

  console.log('\n[4] Testing Date Formatting');
  test('Produces readable date string', () => {
    const timestamp = 1700000000000;
    const formatted = formatDate(timestamp);
    assert.strictEqual(typeof formatted, 'string');
    assert.ok(formatted.length > 5);
  });

  console.log('\n[5] Testing Ignored Directories');
  test('Ignored directories set contains standard build and vcs directories', () => {
    assert.ok(IGNORED_DIRS.has('node_modules'));
    assert.ok(IGNORED_DIRS.has('.git'));
    assert.ok(IGNORED_DIRS.has('dist'));
    assert.ok(IGNORED_DIRS.has('.next'));
  });

  console.log('\n[6] Testing Directory Scanning on sample-media/');
  const sampleDir = path.join(__dirname, '..', 'sample-media');

  await testAsync('Recursive scan detects all generated sample media items', async () => {
    const { items, subfolders, stats } = await scanFolder(sampleDir, true, mockWebview);

    assert.ok(items.length >= 7, `Expected at least 7 items, got ${items.length}`);
    assert.ok(stats.totalCount >= 7);
    assert.ok(stats.totalSize > 0);
    assert.ok(stats.countsByType.image >= 3, `Expected at least 3 images, got ${stats.countsByType.image}`);
    assert.ok(stats.countsByType.svg >= 3, `Expected at least 3 SVGs, got ${stats.countsByType.svg}`);
    assert.ok(stats.countsByType.audio >= 2, `Expected at least 2 audio files, got ${stats.countsByType.audio}`);
    assert.ok(stats.countsByType['3d'] >= 1, `Expected at least 1 3d file, got ${stats.countsByType['3d']}`);

    // Verify subfolders list
    assert.ok(subfolders.length >= 4, `Expected at least 4 subfolders, got ${subfolders.length}`);
    const subNames = subfolders.map((s) => s.name);
    assert.ok(subNames.includes('images'));
    assert.ok(subNames.includes('icons'));
    assert.ok(subNames.includes('audio'));
    assert.ok(subNames.includes('3d_models'));

    // Check item attributes
    for (const it of items) {
      assert.ok(it.id);
      assert.ok(it.name);
      assert.ok(it.path);
      assert.ok(it.relativePath);
      assert.ok(it.type);
      assert.ok(it.mimeType);
      assert.ok(it.formattedSize);
      assert.ok(it.webviewUri.startsWith('vscode-webview-resource://'));
    }
  });

  await testAsync('Non-recursive scan on subfolder', async () => {
    const iconsDir = path.join(sampleDir, 'icons');
    const { items, stats } = await scanFolder(iconsDir, false, mockWebview);
    assert.strictEqual(items.length, 3);
    assert.strictEqual(stats.totalCount, 3);
    assert.strictEqual(stats.countsByType.svg, 3);
  });

  await testAsync('Direct subfolders listing', async () => {
    const subfolders = await getDirectSubfolders(sampleDir);
    const names = subfolders.map((s) => s.name);
    assert.ok(names.includes('images'));
    assert.ok(names.includes('icons'));
  });

  console.log('\n----------------------------------------');
  console.log(`Results: ${passed} passed, ${failed} failed.`);
  console.log('----------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Test runner fatal error:', err);
  process.exit(1);
});
