const esbuild = require('esbuild');

const isWatch = process.argv.includes('--watch');
const isProduction = process.argv.includes('--production');

async function main() {
  const extensionCtx = await esbuild.context({
    entryPoints: ['src/extension.ts'],
    bundle: true,
    outfile: 'dist/extension.js',
    external: ['vscode'],
    format: 'cjs',
    platform: 'node',
    target: 'node18',
    sourcemap: !isProduction,
    minify: isProduction,
    logLevel: 'info',
  });

  const webviewCtx = await esbuild.context({
    entryPoints: ['src/webview/index.tsx'],
    bundle: true,
    outfile: 'dist/webview.js',
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    sourcemap: !isProduction,
    minify: isProduction,
    define: {
      'process.env.NODE_ENV': isProduction ? '"production"' : '"development"',
    },
    logLevel: 'info',
  });

  const workerCtx = await esbuild.context({
    entryPoints: ['src/webview/workers/thumbnailWorker.ts'],
    bundle: true,
    outfile: 'dist/thumbnailWorker.js',
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    sourcemap: !isProduction,
    minify: isProduction,
    logLevel: 'info',
  });

  if (isWatch) {
    console.log('[Media Browser] Watching for changes...');
    await extensionCtx.watch();
    await webviewCtx.watch();
    await workerCtx.watch();
  } else {
    console.log('[Media Browser] Building extension, webview, and worker...');
    await extensionCtx.rebuild();
    await webviewCtx.rebuild();
    await workerCtx.rebuild();
    await extensionCtx.dispose();
    await webviewCtx.dispose();
    await workerCtx.dispose();
    console.log('[Media Browser] Build completed successfully.');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
