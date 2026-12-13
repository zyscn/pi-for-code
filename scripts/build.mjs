import { build, context } from 'esbuild';
import { mkdir } from 'node:fs/promises';
await mkdir('dist', { recursive: true });
const configs = [
  { entryPoints: ['src/extension.ts'], outfile: 'dist/extension.cjs', bundle: true, platform: 'node', format: 'cjs', target: 'node20', external: ['vscode'], sourcemap: true },
  { entryPoints: ['webview/main.tsx'], outfile: 'dist/webview.js', bundle: true, platform: 'browser', format: 'iife', target: 'es2022', minify: !process.argv.includes('--watch'), sourcemap: true },
  { entryPoints: ['webview/remote-browser.ts'], outfile: 'dist/remote.js', bundle: true, platform: 'browser', format: 'iife', target: 'es2022', minify: !process.argv.includes('--watch'), sourcemap: true },
  { entryPoints: ['src/guard.ts'], outfile: 'dist/guard.mjs', bundle: true, platform: 'node', format: 'esm', target: 'node22' }
];
if (process.argv.includes('--watch')) {
  for (const config of configs) { const ctx = await context(config); await ctx.watch(); }
  console.log('Watching Pi extension and webview.');
} else { await Promise.all(configs.map(config => build(config))); }
