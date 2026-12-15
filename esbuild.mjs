import esbuild from 'esbuild';
import fs from 'node:fs';

/**
 * One ESM module per subpath export, for a host page, a VS Code extension host
 * or a test. Dependencies stay external: the consumer installs them with the
 * package. Types come from `tsc` (`tsconfig.build.json`).
 */
await esbuild.build({
  entryPoints: {
    'host/index': 'src/host/index.ts',
    'theme/index': 'src/theme/index.ts',
    'chart/index': 'src/chart/index.ts',
    'chart/internal': 'src/chart/internal.ts',
    'data/index': 'src/data/index.ts',
    'editor/index': 'src/editor/index.ts',
    'dom/tooltip': 'src/dom/tooltip.ts',
  },
  outdir: 'dist',
  bundle: true,
  splitting: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2020',
  packages: 'external',
  sourcemap: true,
  logLevel: 'warning',
});

/**
 * The chart page bundle, with `klinecharts` inlined: PyneIDE serves it to its
 * webviews, a web app to an iframe next to `chart.html`.
 */
await esbuild.build({
  entryPoints: ['src/chart/page/main.ts'],
  outfile: 'dist/chart/chart.js',
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  minify: true,
  sourcemap: true,
  logLevel: 'warning',
});

/** The chart page for a web app's iframe: same origin as the app, bundle next to it. */
const { chartHtml } = await import('./dist/chart/index.js');
fs.writeFileSync(
  'dist/chart/chart.html',
  chartHtml({ cspSource: "'self'", scripts: [{ src: 'chart.js' }], host: 'web' })
);
