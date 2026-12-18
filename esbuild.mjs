import esbuild from 'esbuild';
import crypto from 'node:crypto';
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
    'inputs/index': 'src/inputs/index.ts',
    'dashboard/index': 'src/dashboard/index.ts',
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

/**
 * The chart page for a web app's iframe: same origin as the app, bundle next to
 * it. The host's theme is applied inline in the head, before the first paint,
 * and the page's CSP allows that one script by its hash.
 */
const earlyTheme = await esbuild.build({
  entryPoints: ['src/chart/page/earlyTheme.ts'],
  write: false,
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2020',
  minify: true,
  logLevel: 'warning',
});
const earlyThemeCode = earlyTheme.outputFiles[0].text.trim();
// The template escapes `</script`, which would break the hash
if (/<\/script/i.test(earlyThemeCode)) throw new Error('The inline theme script contains </script');
const earlyThemeHash = `'sha256-${crypto.createHash('sha256').update(earlyThemeCode).digest('base64')}'`;

const { chartHtml } = await import('./dist/chart/index.js');
const webPage = {
  cspSource: "'self'",
  headScripts: [{ code: earlyThemeCode }],
  scriptHashes: [earlyThemeHash],
  scripts: [{ src: 'chart.js' }],
  host: 'web',
};
fs.writeFileSync('dist/chart/chart.html', chartHtml(webPage));
// A web dashboard's cell: the same page with the cell's controls
fs.writeFileSync('dist/chart/chart-cell.html', chartHtml({ ...webPage, embedded: true }));
