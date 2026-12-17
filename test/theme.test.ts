import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { chartHtml } from '../dist/chart/index.js';
import { THEME_VARS, vscodeThemeCss } from '../dist/theme/index.js';

/** Every source file outside the theme module, which alone may name VS Code's variables. */
function sources(dir = 'src'): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return file === path.join('src', 'theme') ? [] : sources(file);
    return file.endsWith('.ts') ? [file] : [];
  });
}

test('every token in use is mapped, and only the theme module names VS Code variables', () => {
  const known = new Set<string>(THEME_VARS);
  const unknown = new Set<string>();
  const vscode: string[] = [];
  for (const file of sources()) {
    const text = fs.readFileSync(file, 'utf8');
    for (const [, name] of text.matchAll(/--pc-([A-Za-z0-9.-]*[A-Za-z0-9])/g)) {
      if (!known.has(name)) unknown.add(`${file}: ${name}`);
    }
    if (text.includes('--vscode-')) vscode.push(file);
  }
  assert.deepEqual([...unknown], []);
  assert.deepEqual(vscode, []);
});

test('the VS Code map covers every token', () => {
  const css = vscodeThemeCss();
  for (const name of THEME_VARS) assert.ok(css.includes(`--pc-${name}: var(--vscode-${name});`), name);
});

test('the page template maps the theme for VS Code and paints its own background for the web', () => {
  const vscodePage = chartHtml({ cspSource: 'vscode-resource:', scripts: [{ src: 'chart.js' }] });
  const webPage = fs.readFileSync('dist/chart/chart.html', 'utf8');
  assert.ok(vscodePage.includes(vscodeThemeCss()));
  assert.ok(!webPage.includes('--vscode-'));
  assert.ok(webPage.includes('body { background: var(--pc-editor-background)'));
  assert.ok(webPage.includes(`script-src 'self' 'sha256-`));
  assert.ok(webPage.includes('<script src="chart.js"></script>'));
});

test('the web page applies the host theme inline before it paints, allowed by its hash', () => {
  const webPage = fs.readFileSync('dist/chart/chart.html', 'utf8');
  const head = webPage.slice(0, webPage.indexOf('</head>'));
  const inline = head.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(inline, 'no inline script in the head');
  const hash = crypto.createHash('sha256').update(inline[1]).digest('base64');
  assert.ok(head.includes(`'sha256-${hash}'`));
  assert.ok(head.indexOf('Content-Security-Policy') < head.indexOf('<script>'));
  assert.ok(webPage.includes(':root[data-pc-scheme="dark"] { color-scheme: dark; }'));
});
