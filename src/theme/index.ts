/**
 * Theme tokens. Components style themselves with `--pc-<name>` custom properties
 * and know nothing of their host's design system. The names follow VS Code's
 * theme colors, so in VS Code every token maps 1:1 to a `--vscode-<name>`
 * variable; a web host sets the tokens from its own design tokens.
 *
 * A component reads the color scheme (light or dark) from the root element's
 * `data-pc-scheme` attribute.
 */

/** Every token a component uses. A web host that leaves one unset gets the CSS fallback. */
export const THEME_VARS = [
  'badge-background',
  'badge-foreground',
  'button-background',
  'button-foreground',
  'button-hoverBackground',
  'button-secondaryBackground',
  'button-secondaryForeground',
  'button-secondaryHoverBackground',
  'charts-blue',
  'charts-green',
  'charts-red',
  'debugIcon-breakpointDisabledForeground',
  'debugIcon-breakpointForeground',
  'descriptionForeground',
  'editor-background',
  'editor-font-family',
  'editor-foreground',
  'editorGroup-dropBackground',
  'editorHoverWidget-background',
  'editorHoverWidget-border',
  'editorHoverWidget-foreground',
  'editorWarning-foreground',
  'editorWidget-background',
  'editorWidget-border',
  'editorWidget-foreground',
  'errorForeground',
  'focusBorder',
  'font-family',
  'foreground',
  'input-background',
  'input-border',
  'input-foreground',
  'list-activeSelectionBackground',
  'list-activeSelectionForeground',
  'list-hoverBackground',
  'list-inactiveSelectionBackground',
  'list-inactiveSelectionForeground',
  'panel-border',
  'panelTitle-activeBorder',
  'panelTitle-activeForeground',
  'progressBar-background',
  'sash-hoverBorder',
  'testing-iconPassed',
  'textLink-foreground',
  'toolbar-activeBackground',
  'toolbar-hoverBackground',
  'widget-shadow',
] as const;

export type ThemeVar = (typeof THEME_VARS)[number];

export type Scheme = 'light' | 'dark';

/** The theme a web host hands to a component. */
export interface HostTheme {
  scheme: Scheme;
  vars: Partial<Record<ThemeVar, string>>;
}

/** The stylesheet that maps every token to its VS Code variable. */
export function vscodeThemeCss(): string {
  return `:root { ${THEME_VARS.map((name) => `--pc-${name}: var(--vscode-${name});`).join(' ')} }`;
}

/**
 * Keeps `data-pc-scheme` in step with VS Code's theme kind, which VS Code sets as
 * a class on the body: dark for `vscode-dark` and `vscode-high-contrast`, light
 * otherwise.
 */
export function followVscodeScheme(doc: Document = document): void {
  const sync = () => {
    const classes = doc.body?.classList;
    const dark = !!classes && (classes.contains('vscode-dark') || classes.contains('vscode-high-contrast'));
    const scheme: Scheme = dark ? 'dark' : 'light';
    if (doc.documentElement.dataset.pcScheme !== scheme) doc.documentElement.dataset.pcScheme = scheme;
  };
  sync();
  if (doc.body) new MutationObserver(sync).observe(doc.body, { attributes: true, attributeFilter: ['class'] });
}

/** For a VS Code webview whose page does not include `vscodeThemeCss()` itself. */
export function installVscodeTheme(doc: Document = document): void {
  const style = doc.createElement('style');
  style.textContent = vscodeThemeCss();
  doc.head.appendChild(style);
  followVscodeScheme(doc);
}

/** Sets the tokens and the scheme a web host passed. */
export function applyHostTheme(theme: HostTheme, doc: Document = document): void {
  const root = doc.documentElement;
  for (const name of THEME_VARS) {
    const value = theme.vars[name];
    if (value) root.style.setProperty(`--pc-${name}`, value);
    else root.style.removeProperty(`--pc-${name}`);
  }
  root.dataset.pcScheme = theme.scheme;
}

export function isDarkScheme(doc: Document = document): boolean {
  return doc.documentElement.dataset.pcScheme === 'dark';
}
