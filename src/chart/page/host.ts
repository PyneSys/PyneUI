/**
 * The page's host. In a VS Code webview, or in a dashboard frame whose shim
 * stands in for the webview API, it talks through `acquireVsCodeApi()`. In a
 * web app's iframe it talks to the parent window, and takes the theme from the
 * URL fragment as JSON:
 *
 *   chart.html#{"scheme":"dark","vars":{"editor-background":"#171E1B", ...}}
 */
import { frameHost, vscodeHost, type Host } from '../../host';
import { applyHostTheme, followVscodeScheme, type HostTheme } from '../../theme';
import type { ChartInMessage, ChartOutMessage } from '../messages';

function fragmentTheme(): HostTheme {
  try {
    const parsed = JSON.parse(decodeURIComponent(location.hash.slice(1)) || '{}') as Partial<HostTheme>;
    return { scheme: parsed.scheme === 'dark' ? 'dark' : 'light', vars: parsed.vars ?? {} };
  } catch {
    return { scheme: 'light', vars: {} };
  }
}

export function pageHost(): Host<ChartOutMessage, ChartInMessage> {
  if (typeof (window as { acquireVsCodeApi?: unknown }).acquireVsCodeApi === 'function') {
    followVscodeScheme();
    return vscodeHost();
  }
  applyHostTheme(fragmentTheme());
  return frameHost({ origin: location.origin });
}
