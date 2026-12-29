/**
 * The dashboard page's stylesheet. Every rule is scoped to the page's root, so
 * the page can be mounted straight into a host page without restyling it;
 * colours come from PyneUI's `--pc-*` theme tokens.
 */

const STYLE_ID = 'pyne-dashboard-style';

const CSS = `
.pyne-dashboard {
  position: relative; display: flex; flex-direction: column; width: 100%; height: 100%;
  overflow: hidden; box-sizing: border-box; font-family: var(--pc-font-family, sans-serif);
  font-size: 12px; color: var(--pc-foreground, #ccc);
}
.pyne-dashboard [hidden] { display: none !important; }
.pyne-dashboard button { font: inherit; color: inherit; }
.pyne-dashboard button:disabled { opacity: 0.4; cursor: default; }
.pyne-dashboard .pd-primary {
  height: 28px; padding: 0 14px; border: 0; border-radius: 4px; cursor: pointer;
  background: var(--pc-button-background, #0e639c); color: var(--pc-button-foreground, #fff);
}
.pyne-dashboard .pd-primary:hover { background: var(--pc-button-hoverBackground, #1177bb); }
.pyne-dashboard .pd-area { position: relative; flex: 1; min-height: 0; }
.pyne-dashboard .pd-cell {
  position: absolute; display: flex; flex-direction: column; overflow: hidden;
  border: 1px solid var(--pc-panel-border, #444); box-sizing: border-box;
}
.pyne-dashboard .pd-frame { flex: 1; min-height: 0; width: 100%; border: 0; display: block; }
/* Below the chart's 36px toolbar */
.pyne-dashboard .pd-overlay {
  position: absolute; inset: 36px 0 0 0; display: flex; flex-direction: column; gap: 12px;
  align-items: center; justify-content: center; padding: 20px; text-align: center;
  background: var(--pc-editor-background, #1e1e1e);
}
.pyne-dashboard .pd-overlay-message {
  max-width: 520px; white-space: pre-wrap; color: var(--pc-errorForeground, #f14c4c);
}
/* A downloading history: over the empty chart, which stays visible */
.pyne-dashboard .pd-overlay.loading { background: transparent; pointer-events: none; }
.pyne-dashboard .pd-loading {
  display: grid; gap: 8px; width: min(280px, calc(100% - 48px)); font-size: 13px;
  color: var(--pc-foreground, #ccc);
}
.pyne-dashboard .pd-loading-detail { font-size: 12px; color: var(--pc-descriptionForeground, #999); }
.pyne-dashboard .pd-spinner {
  width: 30px; height: 30px; box-sizing: border-box; border-radius: 50%;
  border: 3px solid color-mix(in srgb, var(--pc-foreground, #ccc) 18%, transparent);
  border-top-color: var(--pc-progressBar-background, #0e70c0);
  animation: pd-spin 0.9s linear infinite;
}
.pyne-dashboard .pd-spinner-label { font-size: 13px; color: var(--pc-descriptionForeground, #999); }
@keyframes pd-spin { to { transform: rotate(360deg); } }
.pyne-dashboard .pd-progress {
  height: 5px; overflow: hidden; border-radius: 4px;
  background: color-mix(in srgb, var(--pc-foreground, #ccc) 14%, transparent);
}
.pyne-dashboard .pd-progress-fill {
  height: 100%; border-radius: inherit; transition: width 100ms linear;
  background-color: var(--pc-progressBar-background, #0e70c0);
  background-image: linear-gradient(45deg, rgba(255, 255, 255, 0.15) 25%, transparent 25%,
    transparent 50%, rgba(255, 255, 255, 0.15) 50%, rgba(255, 255, 255, 0.15) 75%, transparent 75%);
  background-size: 20px 20px; animation: pd-stripes 1s linear infinite;
}
@keyframes pd-stripes { from { background-position: 20px 0; } to { background-position: 0 0; } }
@media (prefers-reduced-motion: reduce) {
  .pyne-dashboard .pd-progress-fill { transition: none; animation: none; }
  .pyne-dashboard .pd-spinner { animation: none; }
}
.pyne-dashboard .pd-splitter { position: absolute; z-index: 2; }
.pyne-dashboard .pd-splitter.horizontal { cursor: col-resize; }
.pyne-dashboard .pd-splitter.vertical { cursor: row-resize; }
.pyne-dashboard .pd-splitter:hover, .pyne-dashboard.dragging .pd-splitter {
  background: var(--pc-sash-hoverBorder, var(--pc-focusBorder, #007fd4));
}
.pyne-dashboard.dragging .pd-frame { pointer-events: none; }
/* A chart dragged by its grip, and where it would land */
.pyne-dashboard.moving-chart { cursor: grabbing; }
.pyne-dashboard .pd-cell.moving { opacity: 0.55; }
.pyne-dashboard .pd-drop {
  position: absolute; z-index: 3; pointer-events: none; box-sizing: border-box;
  background: var(--pc-editorGroup-dropBackground, rgba(83, 89, 93, 0.5));
  border: 1px solid var(--pc-focusBorder, #007fd4);
  transition: left 80ms ease-out, top 80ms ease-out, width 80ms ease-out, height 80ms ease-out;
}
@media (prefers-reduced-motion: reduce) { .pyne-dashboard .pd-drop { transition: none; } }
/* A maximized chart fills the area; the others keep their size behind it */
.pyne-dashboard .pd-cell.behind { visibility: hidden; }
.pyne-dashboard.has-maximized .pd-splitter { display: none; }
.pyne-dashboard.drag-x { cursor: col-resize; }
.pyne-dashboard.drag-y { cursor: row-resize; }
.pyne-dashboard .pd-placeholder {
  position: absolute; inset: 0; display: flex; flex-direction: column; gap: 14px;
  align-items: center; justify-content: center; text-align: center; padding: 24px;
}
.pyne-dashboard .pd-placeholder h2 { margin: 0; font-size: 16px; font-weight: 600; }
.pyne-dashboard .pd-placeholder p {
  margin: 0; max-width: 460px; color: var(--pc-descriptionForeground, #999); line-height: 1.5;
}
.pyne-dashboard .pd-error-message {
  max-width: 90%; overflow: auto; text-align: left; white-space: pre;
  color: var(--pc-errorForeground, #f14c4c); font-family: var(--pc-editor-font-family, monospace);
}
`;

/**
 * Adds the dashboard page's stylesheet to `doc`, once.
 * @param doc - The document the page is mounted in
 */
export function installDashboardStyle(doc: Document = document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}
