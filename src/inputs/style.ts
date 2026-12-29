/**
 * The inputs form's stylesheet. Every rule is scoped to the form's root, so the
 * form can be mounted straight into a host page without restyling it; colours
 * come from PyneUI's `--pc-*` theme tokens.
 */

const STYLE_ID = 'pyne-inputs-style';

const CSS = `
.pyne-inputs {
  box-sizing: border-box; max-width: 720px; margin: 0 auto; padding: 12px 16px 80px;
  font-family: var(--pc-font-family, sans-serif); font-size: 13px;
  color: var(--pc-foreground, #ccc);
}
.pyne-inputs *, .pyne-inputs *::before, .pyne-inputs *::after { box-sizing: border-box; }
.pyne-inputs [hidden] { display: none !important; }
.pyne-inputs .pi-top { position: sticky; top: 0; z-index: 2;
  background: var(--pc-editor-background, #1e1e1e);
  border-bottom: 1px solid var(--pc-panel-border, #444); }
.pyne-inputs .pi-header { padding: 8px 0 10px; display: flex; align-items: center; gap: 12px; }
.pyne-inputs .pi-header.pi-wrap { flex-wrap: wrap; row-gap: 8px; }
.pyne-inputs .pi-auto { display: inline-flex; flex: 0 1 auto; align-items: center; gap: 6px; font-size: 12px;
  line-height: 1.4; cursor: pointer; }
.pyne-inputs .pi-actions { display: flex; flex: 0 0 auto; align-items: center; gap: 8px; margin-left: auto; }
.pyne-inputs .pi-actions > button { white-space: nowrap; }
.pyne-inputs .pi-tabs { display: flex; gap: 2px; }
.pyne-inputs .pi-tabs > button { background: none; color: var(--pc-descriptionForeground, #999);
  border: none; border-bottom: 2px solid transparent; border-radius: 0;
  padding: 4px 12px 6px; font-size: 12px; }
.pyne-inputs .pi-tabs > button:hover { background: none; color: var(--pc-foreground, #ccc); }
.pyne-inputs .pi-tabs > button[aria-selected=true] { color: var(--pc-foreground, #ccc);
  border-bottom-color: var(--pc-focusBorder, var(--pc-button-background, #0e639c)); }
.pyne-inputs .pi-title { font-size: 14px; font-weight: 600; flex: 1 1 auto; min-width: 0;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pyne-inputs .pi-warning { color: var(--pc-descriptionForeground, #999); font-size: 12px; padding: 8px 0; }
.pyne-inputs .pi-status { padding: 0 0 8px; overflow-wrap: anywhere; color: var(--pc-errorForeground, #f48771); }
.pyne-inputs .pi-status.pi-note { color: var(--pc-descriptionForeground, #999); }
.pyne-inputs .pi-group { margin-top: 16px; }
.pyne-inputs .pi-group > h3 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em;
  color: var(--pc-descriptionForeground, #999); margin: 0 0 6px; font-weight: 600; }
.pyne-inputs .pi-field { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) 18px;
  align-items: center; gap: 8px; padding: 4px 0; }
.pyne-inputs .pi-property { grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr) 18px 18px;
  align-items: start; }
.pyne-inputs .pi-field > label { min-width: 0; overflow-wrap: anywhere; line-height: 1.4; }
.pyne-inputs .pi-help { flex: 0 0 18px; width: 18px; height: 18px;
  display: inline-flex; align-items: center; justify-content: center;
  border-radius: 50%; border: 1px solid var(--pc-descriptionForeground, #999);
  color: var(--pc-descriptionForeground, #999);
  font-size: 11px; line-height: 1; font-weight: 600; cursor: pointer;
  user-select: none; opacity: 0.7; }
.pyne-inputs .pi-help:hover { opacity: 1; color: var(--pc-foreground, #ccc);
  border-color: var(--pc-foreground, #ccc); }
.pyne-inputs .pi-help.pi-empty-help { border: none; cursor: default; }
.pyne-inputs .pi-control { min-width: 0; display: flex; flex: 1 1 auto; align-items: center; gap: 8px; }
.pyne-inputs input[type=text], .pyne-inputs input[type=number], .pyne-inputs input[type=datetime-local],
.pyne-inputs select {
  width: 100%; min-width: 0; margin: 0;
  background: var(--pc-input-background, #3c3c3c); color: var(--pc-input-foreground, #ccc);
  border: 1px solid var(--pc-input-border, var(--pc-panel-border, #444));
  border-radius: 2px; padding: 3px 6px; font-family: inherit; font-size: 12px; line-height: 1.4;
}
.pyne-inputs input:disabled, .pyne-inputs select:disabled { opacity: 0.6; cursor: not-allowed; }
.pyne-inputs input[type=checkbox] { width: 16px; height: 16px; margin: 0; flex: 0 0 16px; }
.pyne-inputs input[type=color] { width: 40px; height: 24px; flex: 0 0 40px;
  padding: 0; border: none; background: none; }
.pyne-inputs button {
  background: var(--pc-button-background, #0e639c); color: var(--pc-button-foreground, #fff);
  border: none; border-radius: 2px; padding: 5px 14px; cursor: pointer;
  font-family: inherit; font-size: 12px;
}
.pyne-inputs button:hover { background: var(--pc-button-hoverBackground, #1177bb); }
.pyne-inputs button:disabled { opacity: 0.6; cursor: default; }
.pyne-inputs button.pi-save { display: inline-grid; }
.pyne-inputs button.pi-save > span { grid-area: 1 / 1; }
.pyne-inputs button.pi-save > .pi-off { visibility: hidden; }
.pyne-inputs button.pi-secondary {
  background: var(--pc-button-secondaryBackground, transparent);
  color: var(--pc-button-secondaryForeground, var(--pc-foreground, #ccc));
  border: 1px solid var(--pc-panel-border, #444);
}
.pyne-inputs button.pi-secondary:hover {
  background: var(--pc-button-secondaryHoverBackground, var(--pc-toolbar-hoverBackground, #444));
}
.pyne-inputs .pi-numeric { position: relative; width: 100%; min-width: 0; }
.pyne-inputs .pi-numeric > input { padding-right: 22px; appearance: textfield; }
.pyne-inputs .pi-numeric > input::-webkit-inner-spin-button,
.pyne-inputs .pi-numeric > input::-webkit-outer-spin-button { appearance: none; margin: 0; }
.pyne-inputs .pi-stepper { position: absolute; top: 1px; right: 1px; bottom: 1px;
  display: flex; flex-direction: column; width: 18px; }
.pyne-inputs .pi-stepper > button { flex: 1; min-height: 0; padding: 0; border-radius: 0;
  background: var(--pc-input-background, #3c3c3c); color: var(--pc-input-foreground, #ccc);
  font-size: 10px; line-height: 1; }
.pyne-inputs .pi-stepper > button:hover { background: var(--pc-toolbar-hoverBackground, #444); }
.pyne-inputs .pi-empty { color: var(--pc-descriptionForeground, #999); padding: 24px 0; }
.pyne-inputs .pi-property > .pi-control { flex-wrap: wrap; gap: 6px 8px; }
.pyne-inputs .pi-property input[type=number] { flex: 1 1 5rem; min-width: min(5rem, 100%); }
.pyne-inputs .pi-property input[type=checkbox] { margin-top: 3px; }
.pyne-inputs .pi-after { flex: 0 1 auto; min-width: 0; max-width: 100%;
  color: var(--pc-descriptionForeground, #999); font-size: 12px; }
.pyne-inputs .pi-after select { width: auto; max-width: 100%; }
.pyne-inputs .pi-property > label { align-self: start; padding-top: 2px; }
.pyne-inputs .pi-property > .pi-help, .pyne-inputs .pi-property > .pi-revert { align-self: start; margin-top: 2px; }
.pyne-inputs .pi-check { display: inline-flex; align-items: center; gap: 6px; min-width: 0; cursor: pointer; }
.pyne-inputs .pi-check > span { min-width: 0; overflow-wrap: anywhere; }
.pyne-inputs .pi-plot { grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) 18px 0; }
.pyne-inputs .pi-plot select { flex: 0 1 auto; width: auto; max-width: 100%; }
.pyne-inputs .pi-plot .pi-control > input[type=number] { flex: 0 1 6rem; width: 6rem; }
.pyne-inputs .pi-color { display: inline-flex; flex: 0 0 auto; align-items: center; gap: 4px; }
.pyne-inputs .pi-color > input[type=number] { flex: 0 0 3.5rem; width: 3.5rem; min-width: 0; }
.pyne-inputs .pi-color-name { color: var(--pc-descriptionForeground, #999); font-size: 12px; }
.pyne-inputs .pi-field.pi-modified > label { font-weight: 600; }
.pyne-inputs .pi-field.pi-modified > label::before { content: '●'; font-size: 8px; margin-right: 6px;
  vertical-align: middle; color: var(--pc-focusBorder, var(--pc-button-background, #0e639c)); }
.pyne-inputs .pi-revert { flex: 0 0 18px; width: 18px; height: 18px; padding: 0; line-height: 1;
  background: none; color: var(--pc-descriptionForeground, #999); font-size: 16px;
  visibility: hidden; }
.pyne-inputs .pi-revert:hover { background: none; color: var(--pc-foreground, #ccc); }
.pyne-inputs .pi-field.pi-modified .pi-revert { visibility: visible; }
.pyne-inputs-tip { position: fixed; z-index: 2147483646; max-width: min(320px, calc(100vw - 16px));
  box-sizing: border-box; font-family: var(--pc-font-family, sans-serif);
  background: var(--pc-editorHoverWidget-background, #252526);
  color: var(--pc-editorHoverWidget-foreground, var(--pc-foreground, #ccc));
  border: 1px solid var(--pc-editorHoverWidget-border, #454545);
  border-radius: 4px; padding: 8px 10px; font-size: 13px; line-height: 1.45;
  box-shadow: 0 2px 8px var(--pc-widget-shadow, rgba(0, 0, 0, 0.4)); }
@media (max-width: 600px) {
  .pyne-inputs { padding: 8px 12px 40px; }
  .pyne-inputs .pi-header { flex-wrap: wrap; gap: 8px; }
  .pyne-inputs .pi-title { flex-basis: 100%; white-space: normal; overflow-wrap: anywhere; }
  .pyne-inputs .pi-field { padding: 6px 0; }
}
`;

/** Adds the stylesheet to `doc` once. */
export function installInputsStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = CSS;
  doc.head.appendChild(style);
}
