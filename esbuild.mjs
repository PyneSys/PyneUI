import esbuild from 'esbuild';

/**
 * One ESM module per subpath export, for a component mounted straight into the
 * page or for the embedder's side of a frame. Types come from `tsc`
 * (`tsconfig.build.json`). Page bundles (IIFE + CSS + HTML) for components that
 * run in an iframe are added with the first such component.
 */
const modules = {
  'host/index': 'src/host/index.ts',
};

await esbuild.build({
  entryPoints: modules,
  outdir: 'dist',
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2020',
  sourcemap: true,
  logLevel: 'warning',
});
