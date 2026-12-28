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
const os = require('os');
const esbuild = require('esbuild');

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
  formatDuration,
  scanFolder,
  getDirectSubfolders,
  calculateStorageRelativePath,
  IGNORED_DIRS,
  ThumbnailCacheService,
  shouldHandleWatcherEvent,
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

  console.log('\n[7] Testing calculateStorageRelativePath (Full Relative Path from Storage)');
  test('Path inside storage directory returns path starting with storage/', () => {
    const res = calculateStorageRelativePath('/var/www/project/storage/images/photo.png', '/var/www/project/storage/images');
    assert.strictEqual(res, 'storage/images/photo.png');
  });

  test('Windows backslashes normalized to forward slashes with storage prefix', () => {
    const res = calculateStorageRelativePath('D:\\Code\\my-app\\storage\\images\\cat.jpg', 'D:\\Code\\my-app\\storage\\images');
    assert.strictEqual(res, 'storage/images/cat.jpg');
  });

  test('Public storage path (public/storage/...) returns path starting with storage/', () => {
    const res = calculateStorageRelativePath('/app/public/storage/products/item.webp', '/app/public/storage');
    assert.strictEqual(res, 'storage/products/item.webp');
  });

  test('Directly in storage folder returns storage/filename', () => {
    const res = calculateStorageRelativePath('C:\\project\\storage\\logo.png', 'C:\\project\\storage');
    assert.strictEqual(res, 'storage/logo.png');
  });

  test('Deep subfolder inside storage preserves full path from storage', () => {
    const res = calculateStorageRelativePath('D:\\app\\storage\\app\\public\\banners\\hero.jpg', 'D:\\app\\storage\\app\\public\\banners');
    assert.strictEqual(res, 'storage/app/public/banners/hero.jpg');
  });

  test('File named storage.png is not mistaken for a storage directory', () => {
    const res = calculateStorageRelativePath('/project/assets/storage.png', '/project/assets');
    assert.strictEqual(res, 'storage.png');
  });

  test('Custom storage folder name config is respected', () => {
    const res = calculateStorageRelativePath('/project/uploads/images/photo.png', '/project/uploads', 'uploads');
    assert.strictEqual(res, 'uploads/images/photo.png');
  });

  test('Fallback when no storage directory exists', () => {
    const res = calculateStorageRelativePath('/project/src/assets/icon.svg', '/project/src/assets');
    assert.strictEqual(res, 'icon.svg');
  });

  console.log('\n[8] Testing ThumbnailCacheService Persistence & Invalidation');
  const tmpCacheRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mb-cache-test-'));
  try {
    await testAsync('Caches WebP buffer, reloads index, invalidates, and clears cleanly', async () => {
      const cache1 = new ThumbnailCacheService(tmpCacheRoot);
      await cache1.ensureInitialized();

      const fakeFile = path.join(sampleDir, 'images', 'red-pixel.png');
      const fakeWebp = Buffer.from('RIFFtestwebpdata');
      const writtenPath = await cache1.put(fakeFile, 1024, 1700000000123, 1920, 1080, fakeWebp);
      assert.ok(writtenPath && fs.existsSync(writtenPath));

      const hit1 = cache1.getCached(fakeFile, 1024, 1700000000123);
      assert.ok(hit1);
      assert.strictEqual(hit1.width, 1920);
      assert.strictEqual(hit1.height, 1080);

      // Different mtime or size must miss
      assert.strictEqual(cache1.getCached(fakeFile, 1024, 1700000000999), null);
      assert.strictEqual(cache1.getCached(fakeFile, 2048, 1700000000123), null);

      await cache1.flushIndex();
      cache1.dispose();

      // Reload from disk in a fresh service instance
      const cache2 = new ThumbnailCacheService(tmpCacheRoot);
      await cache2.ensureInitialized();
      const hit2 = cache2.getCached(fakeFile, 1024, 1700000000123);
      assert.ok(hit2);
      assert.strictEqual(hit2.width, 1920);
      assert.strictEqual(hit2.height, 1080);

      cache2.invalidate(fakeFile, 1024, 1700000000123);
      assert.strictEqual(cache2.getCached(fakeFile, 1024, 1700000000123), null);

      await cache2.put(fakeFile, 1024, 1700000000123, 800, 600, fakeWebp);
      await cache2.clear();
      assert.strictEqual(cache2.getStats().entryCount, 0);
      assert.strictEqual(cache2.getStats().totalBytes, 0);
      cache2.dispose();
    });

    console.log('\n[9] Testing scanFolder Cache Integration & Cancellation');
    await testAsync('scanFolder attaches cached thumbWebviewUri and dimensions on cache hit', async () => {
      const cache = new ThumbnailCacheService(tmpCacheRoot);
      await cache.ensureInitialized();
      const targetImg = path.join(sampleDir, 'images', 'red-pixel.png');
      const stat = fs.statSync(targetImg);
      await cache.put(targetImg, stat.size, stat.mtimeMs, 640, 480, Buffer.from('RIFFmock'));

      const { items } = await scanFolder(sampleDir, true, mockWebview, { thumbnailCache: cache });
      const matched = items.find((it) => it.path === targetImg);
      assert.ok(matched);
      assert.ok(matched.thumbWebviewUri && matched.thumbWebviewUri.endsWith('.webp'));
      assert.strictEqual(matched.width, 640);
      assert.strictEqual(matched.height, 480);
      cache.dispose();
    });

    await testAsync('scanFolder respects aborted signal cleanly', async () => {
      const { items } = await scanFolder(sampleDir, true, mockWebview, {
        signal: { aborted: true },
      });
      assert.strictEqual(items.length, 0);
    });
  } finally {
    fs.rmSync(tmpCacheRoot, { recursive: true, force: true });
  }

  console.log('\n[10] Testing FolderWatcher Event Filtering');
  test('Ignores excluded directories, cache directory, and non-media files', () => {
    const root = path.join('D:', 'Code', 'project');
    const cacheDir = path.join('C:', 'Users', 'dev', 'globalStorage', 'thumb-cache');

    assert.strictEqual(
      shouldHandleWatcherEvent(root, path.join(root, 'node_modules', 'pkg', 'logo.png'), false, [cacheDir]),
      false
    );
    assert.strictEqual(
      shouldHandleWatcherEvent(root, path.join(root, '.git', 'objects', 'aa.png'), false, [cacheDir]),
      false
    );
    assert.strictEqual(
      shouldHandleWatcherEvent(root, path.join(cacheDir, 'abc123.webp'), false, [cacheDir]),
      false
    );
    assert.strictEqual(
      shouldHandleWatcherEvent(root, path.join(root, 'src', 'index.ts'), false, [cacheDir]),
      false
    );
    assert.strictEqual(
      shouldHandleWatcherEvent(root, path.join(root, 'src', 'index.ts'), true, [cacheDir]),
      false
    );
    assert.strictEqual(
      shouldHandleWatcherEvent(root, path.join(root, 'assets', 'hero.png'), false, [cacheDir]),
      true
    );
    assert.strictEqual(
      shouldHandleWatcherEvent(root, path.join(root, 'assets', 'removed-folder'), true, [cacheDir]),
      true
    );
  });

  console.log('\n[11] Testing Virtualizer Geometry & Numeric Sorting');
  function loadTsModuleForTest(entryFile) {
    const out = esbuild.buildSync({
      entryPoints: [path.join(__dirname, '..', entryFile)],
      bundle: true,
      write: false,
      format: 'cjs',
      platform: 'node',
      external: ['react', 'lucide-react'],
    });
    const mod = { exports: {} };
    const fn = new Function('exports', 'require', 'module', out.outputFiles[0].text);
    fn(
      mod.exports,
      (id) => {
        if (id === 'react') return { memo: (c) => c };
        if (id === 'lucide-react') return {};
        return require(id);
      },
      mod
    );
    return mod.exports;
  }

  test('computeGridMetrics and computeGridVisibleRows produce bounded viewport slices', () => {
    const { computeGridMetrics, computeGridVisibleRows, computeListVisibleRange } =
      loadTsModuleForTest('src/webview/hooks/useVirtualizer.ts');

    const metrics = computeGridMetrics(900, 180, 14, 52);
    assert.strictEqual(metrics.columns, 4);
    assert.ok(metrics.cardHeight > 150);

    const range = computeGridVisibleRows(0, 700, 1000, metrics.columns, metrics.rowPitch, 14, 2);
    assert.strictEqual(range.totalRows, 250);
    assert.strictEqual(range.startRow, 0);
    assert.ok(range.endRow < 12, `Expected small bounded endRow, got ${range.endRow}`);

    const midRange = computeGridVisibleRows(
      50 * metrics.rowPitch,
      700,
      1000,
      metrics.columns,
      metrics.rowPitch,
      14,
      2
    );
    assert.strictEqual(midRange.startRow, 48);
    assert.ok(midRange.endRow - midRange.startRow < 12);

    const listRange = computeListVisibleRange(530, 500, 1000, 53, 36, 5);
    assert.ok(listRange.startIndex >= 0 && listRange.endIndex < 30);
    assert.ok(listRange.topPad > 0 && listRange.bottomPad > 0);
  });

  test('sortMediaItems applies natural numeric ordering and deterministic tie-breakers across all 7 modes', () => {
    const { sortMediaItems } = loadTsModuleForTest('src/webview/hooks/useMediaFilter.ts');
    const fixture = [
      { id: '1', name: 'img10.png', relativePath: 'img10.png', path: '/a/img10.png', type: 'image', extension: '.png', size: 200, mtime: 1000 },
      { id: '2', name: 'img2.jpg', relativePath: 'img2.jpg', path: '/a/img2.jpg', type: 'image', extension: '.jpg', size: 500, mtime: 3000 },
      { id: '3', name: 'img1.jpg', relativePath: 'sub2/img1.jpg', path: '/a/sub2/img1.jpg', type: 'image', extension: '.jpg', size: 500, mtime: 3000 },
      { id: '4', name: 'img1.jpg', relativePath: 'sub1/img1.jpg', path: '/a/sub1/img1.jpg', type: 'image', extension: '.jpg', size: 200, mtime: 2000 },
      { id: '5', name: 'clip1.mp4', relativePath: 'clip1.mp4', path: '/a/clip1.mp4', type: 'video', extension: '.mp4', size: 900, mtime: 1500 },
    ];

    assert.deepStrictEqual(
      sortMediaItems(fixture, 'name-asc').map((x) => x.relativePath),
      ['clip1.mp4', 'sub1/img1.jpg', 'sub2/img1.jpg', 'img2.jpg', 'img10.png']
    );
    assert.deepStrictEqual(
      sortMediaItems(fixture, 'name-desc').map((x) => x.relativePath),
      ['img10.png', 'img2.jpg', 'sub2/img1.jpg', 'sub1/img1.jpg', 'clip1.mp4']
    );
    // Size ties break by name/relativePath (independent of concurrent stat input order)
    assert.deepStrictEqual(
      sortMediaItems(fixture, 'size-desc').map((x) => x.relativePath),
      ['clip1.mp4', 'sub2/img1.jpg', 'img2.jpg', 'sub1/img1.jpg', 'img10.png']
    );
    assert.deepStrictEqual(
      sortMediaItems(fixture, 'size-asc').map((x) => x.relativePath),
      ['sub1/img1.jpg', 'img10.png', 'sub2/img1.jpg', 'img2.jpg', 'clip1.mp4']
    );
    // Date ties break by name/relativePath
    assert.deepStrictEqual(
      sortMediaItems(fixture, 'date-desc').map((x) => x.relativePath),
      ['sub2/img1.jpg', 'img2.jpg', 'sub1/img1.jpg', 'clip1.mp4', 'img10.png']
    );
    assert.deepStrictEqual(
      sortMediaItems(fixture, 'date-asc').map((x) => x.relativePath),
      ['img10.png', 'clip1.mp4', 'sub1/img1.jpg', 'sub2/img1.jpg', 'img2.jpg']
    );
    // Type groups by type -> extension -> name/relativePath
    assert.deepStrictEqual(
      sortMediaItems(fixture, 'type').map((x) => x.relativePath),
      ['sub1/img1.jpg', 'sub2/img1.jpg', 'img2.jpg', 'img10.png', 'clip1.mp4']
    );

    // Order must be completely independent of concurrent fileScanner arrival order
    const reversedFixture = [...fixture].reverse();
    for (const mode of ['name-asc', 'name-desc', 'size-desc', 'size-asc', 'date-desc', 'date-asc', 'type']) {
      assert.deepStrictEqual(
        sortMediaItems(reversedFixture, mode).map((x) => x.id),
        sortMediaItems(fixture, mode).map((x) => x.id),
        `Mode ${mode} depended on input order`
      );
    }
  });

  test('getParentFolder preserves Windows drive roots and stops cleanly at root', () => {
    const { getParentFolder } = loadTsModuleForTest('src/webview/components/SubfolderDrawer.tsx');
    assert.strictEqual(getParentFolder('D:\\Code\\vs code media browser ext'), 'D:\\Code');
    assert.strictEqual(getParentFolder('D:\\Code'), 'D:\\');
    assert.strictEqual(getParentFolder('D:\\'), null);
    assert.strictEqual(getParentFolder('D:'), null);
    assert.strictEqual(getParentFolder('/Users/dev/images'), '/Users/dev');
    assert.strictEqual(getParentFolder('/Users'), '/');
    assert.strictEqual(getParentFolder('/'), null);
  });

  test('compareThumbnailJobs prioritizes visible viewport items sequentially before overscan', () => {
    const { compareThumbnailJobs } = loadTsModuleForTest('src/webview/utils/thumbnailManager.ts');
    const jobs = [
      { id: 'overscan-top', isPriority: false, orderIndex: 2 },
      { id: 'vis-3', isPriority: true, orderIndex: 12 },
      { id: 'overscan-bottom', isPriority: false, orderIndex: 20 },
      { id: 'vis-1', isPriority: true, orderIndex: 10 },
      { id: 'vis-2', isPriority: true, orderIndex: 11 },
    ];
    jobs.sort(compareThumbnailJobs);
    assert.deepStrictEqual(
      jobs.map((j) => j.id),
      ['vis-1', 'vis-2', 'vis-3', 'overscan-top', 'overscan-bottom']
    );
  });

  test('computeGridMetrics supports fixedCardHeight and singleColumn layouts', () => {
    const { computeGridMetrics } = loadTsModuleForTest('src/webview/hooks/useVirtualizer.ts');
    const tiles = computeGridMetrics(900, 260, 14, 52, 74, false);
    assert.strictEqual(tiles.columns, 3);
    assert.strictEqual(tiles.cardHeight, 74);
    assert.strictEqual(tiles.rowPitch, 88);

    const content = computeGridMetrics(900, 260, 14, 52, 78, true);
    assert.strictEqual(content.columns, 1);
    assert.strictEqual(content.cardWidth, 900);
    assert.strictEqual(content.cardHeight, 78);
    assert.strictEqual(content.rowPitch, 92);
  });

  test('VIEW_LAYOUT_OPTIONS exposes all 8 Explorer-style view presets', () => {
    const { VIEW_LAYOUT_OPTIONS, getViewLayoutOption } = loadTsModuleForTest('src/webview/components/ViewMenu.tsx');
    assert.deepStrictEqual(
      VIEW_LAYOUT_OPTIONS.map((o) => o.id),
      ['extra-large', 'large', 'medium', 'small', 'list', 'details', 'tiles', 'content']
    );
    assert.ok(VIEW_LAYOUT_OPTIONS.some((o) => o.group === 'sizes'));
    assert.ok(VIEW_LAYOUT_OPTIONS.some((o) => o.group === 'layouts'));
    assert.strictEqual(getViewLayoutOption('tiles').fixedHeight, 74);
    assert.strictEqual(getViewLayoutOption('list').fixedHeight, 34);
    assert.strictEqual(getViewLayoutOption('content').singleColumn, true);
    assert.strictEqual(getViewLayoutOption('medium').id, 'medium');
  });

  test('pruneOldVsixFiles keeps only the latest target VSIX', () => {
    const { pruneOldVsixFiles } = require('../scripts/package-vsix');
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vsix-prune-'));
    try {
      fs.writeFileSync(path.join(tmpDir, 'media-browser-0.2.10.vsix'), 'old');
      fs.writeFileSync(path.join(tmpDir, 'media-browser-0.2.11.vsix'), 'new');
      fs.writeFileSync(path.join(tmpDir, 'package.json'), '{}');

      const removed = pruneOldVsixFiles(tmpDir, 'media-browser-0.2.11.vsix');
      assert.deepStrictEqual(removed, ['media-browser-0.2.10.vsix']);
      assert.deepStrictEqual(fs.readdirSync(tmpDir).sort(), [
        'media-browser-0.2.11.vsix',
        'package.json',
      ]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('folderHistory supports Back/Forward navigation, deduplication, and branch pruning', () => {
    const {
      createInitialFolderHistory,
      recordFolderVisit,
      stepFolderHistory,
      canGoBack,
      canGoForward,
      getBackFolder,
      getForwardFolder,
      getFolderDisplayName,
      isSameFolderPath,
    } = loadTsModuleForTest('src/webview/utils/folderHistory.ts');

    assert.strictEqual(isSameFolderPath('D:\\Photos\\', 'd:/Photos'), true);
    assert.strictEqual(getFolderDisplayName('D:\\'), 'D:\\');
    assert.strictEqual(getFolderDisplayName('D:\\Wall Upload Playground'), 'Wall Upload Playground');

    let state = createInitialFolderHistory();
    assert.strictEqual(canGoBack(state), false);
    assert.strictEqual(canGoForward(state), false);

    state = recordFolderVisit(state, 'D:\\FolderA');
    state = recordFolderVisit(state, 'd:\\foldera\\'); // same folder via refresh -> no duplicate
    assert.deepStrictEqual(state, { entries: ['D:\\FolderA'], index: 0 });

    state = recordFolderVisit(state, 'D:\\FolderB');
    state = recordFolderVisit(state, 'D:\\FolderC');
    assert.strictEqual(canGoBack(state), true);
    assert.strictEqual(canGoForward(state), false);
    assert.strictEqual(getBackFolder(state), 'D:\\FolderB');

    // Go back twice
    const back1 = stepFolderHistory(state, -1);
    assert.strictEqual(back1.targetFolder, 'D:\\FolderB');
    state = recordFolderVisit(back1.nextState, 'D:\\FolderB');
    assert.strictEqual(canGoBack(state), true);
    assert.strictEqual(canGoForward(state), true);
    assert.strictEqual(getForwardFolder(state), 'D:\\FolderC');

    const back2 = stepFolderHistory(state, -1);
    assert.strictEqual(back2.targetFolder, 'D:\\FolderA');
    state = recordFolderVisit(back2.nextState, 'D:\\FolderA');
    assert.strictEqual(canGoBack(state), false);
    assert.strictEqual(canGoForward(state), true);

    // Go forward once then open a new branch D -> C must be truncated
    const fwd1 = stepFolderHistory(state, 1);
    assert.strictEqual(fwd1.targetFolder, 'D:\\FolderB');
    state = recordFolderVisit(fwd1.nextState, 'D:\\FolderB');
    state = recordFolderVisit(state, 'D:\\FolderD');
    assert.deepStrictEqual(state, {
      entries: ['D:\\FolderA', 'D:\\FolderB', 'D:\\FolderD'],
      index: 2,
    });
    assert.strictEqual(canGoForward(state), false);
  });

  test('anchoredRoot keeps root folder and siblings across subfolder navigation', () => {
    const {
      createInitialAnchoredRoot,
      isFolderSameOrDescendant,
      updateAnchoredRoot,
    } = loadTsModuleForTest('src/webview/utils/folderHistory.ts');

    assert.strictEqual(isFolderSameOrDescendant('D:\\Wall\\Anime', 'D:\\Wall'), true);
    assert.strictEqual(isFolderSameOrDescendant('D:\\Wallpaper', 'D:\\Wall'), false);

    let anchor = createInitialAnchoredRoot();
    const rootSubs = [
      { name: 'Folder10', path: 'D:\\Walls\\Folder10', mediaCount: 2 },
      { name: 'Folder2', path: 'D:\\Walls\\Folder2', mediaCount: 5 },
      { name: 'Anime', path: 'D:\\Walls\\Anime', mediaCount: 8 },
    ];
    anchor = updateAnchoredRoot(anchor, 'D:\\Walls', rootSubs, true);
    assert.strictEqual(anchor.rootFolder, 'D:\\Walls');
    // Natural numeric sort puts Folder2 before Folder10
    assert.deepStrictEqual(
      anchor.subfolders.map((s) => s.name),
      ['Anime', 'Folder2', 'Folder10']
    );

    // Navigating into Anime preserves root D:\Walls and its sorted top-level subfolders
    const insideSub = updateAnchoredRoot(
      anchor,
      'D:\\Walls\\Anime',
      [{ name: 'Nested', path: 'D:\\Walls\\Anime\\Nested' }],
      false
    );
    assert.strictEqual(insideSub, anchor);

    // Navigating above/outside root re-anchors cleanly
    const outside = updateAnchoredRoot(
      anchor,
      'E:\\Photos',
      [{ name: 'Trips', path: 'E:\\Photos\\Trips' }],
      false
    );
    assert.strictEqual(outside.rootFolder, 'E:\\Photos');
    assert.deepStrictEqual(outside.subfolders.map((s) => s.name), ['Trips']);

    // Explicit root open even under current root re-anchors to chosen folder
    const explicitNested = updateAnchoredRoot(
      anchor,
      'D:\\Walls\\Anime',
      [{ name: 'Nested', path: 'D:\\Walls\\Anime\\Nested' }],
      true
    );
    assert.strictEqual(explicitNested.rootFolder, 'D:\\Walls\\Anime');
    assert.deepStrictEqual(explicitNested.subfolders.map((s) => s.name), ['Nested']);
  });

  test('recordFolderVisit with isRootReset stops Backward history at the new root', () => {
    const {
      createInitialFolderHistory,
      recordFolderVisit,
      stepFolderHistory,
      canGoBack,
      canGoForward,
    } = loadTsModuleForTest('src/webview/utils/folderHistory.ts');

    let history = createInitialFolderHistory();
    history = recordFolderVisit(history, 'D:\\OldRoot', true);
    history = recordFolderVisit(history, 'D:\\OldRoot\\Sub1', false);
    assert.strictEqual(canGoBack(history), true);

    // Opening a new root resets history so Backward cannot cross back into OldRoot
    history = recordFolderVisit(history, 'D:\\Wall Upload Playground', true);
    assert.deepStrictEqual(history, {
      entries: ['D:\\Wall Upload Playground'],
      index: 0,
    });
    assert.strictEqual(canGoBack(history), false);
    assert.strictEqual(canGoForward(history), false);

    // Switching siblings underneath the new root builds forward/back history only back to the new root
    history = recordFolderVisit(history, 'D:\\Wall Upload Playground\\Anime', false);
    history = recordFolderVisit(history, 'D:\\Wall Upload Playground\\Cars', false);
    assert.strictEqual(canGoBack(history), true);

    const b1 = stepFolderHistory(history, -1);
    assert.strictEqual(b1.targetFolder, 'D:\\Wall Upload Playground\\Anime');
    const b2 = stepFolderHistory(b1.nextState, -1);
    assert.strictEqual(b2.targetFolder, 'D:\\Wall Upload Playground');
    assert.strictEqual(canGoBack(b2.nextState), false);
    assert.strictEqual(stepFolderHistory(b2.nextState, -1).targetFolder, null);
  });

  test('formatFileSize and formatDuration handle edge values safely', () => {
    assert.strictEqual(formatFileSize(-10), '0 B');
    assert.strictEqual(formatFileSize(NaN), '0 B');
    assert.strictEqual(formatFileSize(Infinity), '0 B');
    assert.ok(formatFileSize(1024 ** 6).endsWith('TB'));
    assert.strictEqual(formatDuration(NaN), '0:00');
    assert.strictEqual(formatDuration(Infinity), '0:00');
    assert.strictEqual(formatDuration(-5), '0:00');
    assert.strictEqual(formatDuration(65), '1:05');
    assert.strictEqual(formatDate(NaN), '');
  });

  test('calculateStorageRelativePath handles workspace roots with trailing separator', () => {
    const res = calculateStorageRelativePath(
      'D:\\photos\\vacations\\beach.png',
      'D:\\photos',
      'storage',
      [{ uri: { fsPath: 'D:\\' } }]
    );
    assert.strictEqual(res, 'photos/vacations/beach.png');
  });

  await testAsync('ThumbnailCacheService handles concurrent flushIndex and clear during in-flight put', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mb-cache-race-'));
    try {
      const cache = new ThumbnailCacheService(tmpDir);
      await cache.ensureInitialized();
      const buf = Buffer.from('RIFFwebp');
      const p1 = cache.put(path.join(tmpDir, 'a.png'), 100, 1000, 100, 100, buf);
      const p2 = cache.put(path.join(tmpDir, 'b.png'), 200, 2000, 200, 200, buf);
      await Promise.all([p1, p2]);

      // Concurrent flushes must coalesce without ENOENT on index.json.tmp
      await Promise.all([cache.flushIndex(), cache.flushIndex(), cache.flushIndex()]);
      assert.strictEqual(cache.getStats().entryCount, 2);

      // In-flight put started right before clear must not resurrect entry
      const slowPut = cache.put(path.join(tmpDir, 'c.png'), 300, 3000, 300, 300, buf);
      await cache.clear();
      await slowPut;
      assert.strictEqual(cache.getStats().entryCount, 0);
      assert.strictEqual(cache.getCached(path.join(tmpDir, 'c.png'), 300, 3000), null);
      cache.dispose();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('shouldHandleWatcherEvent handles ignoredPrefixes with trailing separators', () => {
    const root = path.join('D:', 'Code', 'project');
    const cacheDir = path.join('C:', 'Users', 'dev', 'thumb-cache') + path.sep;
    assert.strictEqual(
      shouldHandleWatcherEvent(root, path.join(cacheDir, 'abc.webp'), false, [cacheDir]),
      false
    );
  });

  test('getParentFolder stops cleanly at Windows UNC share roots', () => {
    const { getParentFolder } = loadTsModuleForTest('src/webview/components/SubfolderDrawer.tsx');
    assert.strictEqual(getParentFolder('\\\\server\\share\\media\\cats'), '\\\\server\\share\\media');
    assert.strictEqual(getParentFolder('\\\\server\\share\\media'), '\\\\server\\share');
    assert.strictEqual(getParentFolder('\\\\server\\share'), null);
    assert.strictEqual(getParentFolder('\\\\server\\share\\'), null);
  });

  test('shouldBypassThumbnailWorker routes non-raster, tiny, and special formats directly', () => {
    const { shouldBypassThumbnailWorker } = loadTsModuleForTest('src/webview/utils/thumbnailManager.ts');
    assert.strictEqual(shouldBypassThumbnailWorker({ type: 'video', extension: '.mp4', size: 1000000 }), true);
    assert.strictEqual(shouldBypassThumbnailWorker({ type: 'image', extension: '.svg', size: 200000 }), true);
    assert.strictEqual(shouldBypassThumbnailWorker({ type: 'image', extension: '.ico', size: 200000 }), true);
    assert.strictEqual(shouldBypassThumbnailWorker({ type: 'image', extension: '.tiff', size: 200000 }), true);
    assert.strictEqual(shouldBypassThumbnailWorker({ type: 'image', extension: '.png', size: 10000 }), true);
    assert.strictEqual(shouldBypassThumbnailWorker({ type: 'image', extension: '.png', size: 200000 }), false);
    assert.strictEqual(shouldBypassThumbnailWorker({ type: 'image', extension: '.gif', size: 200000 }), true);
    assert.strictEqual(shouldBypassThumbnailWorker({ type: 'image', extension: '.gif', size: 800000 }), false);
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
