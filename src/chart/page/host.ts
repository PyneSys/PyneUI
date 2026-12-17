/**
 * The page's host. In a VS Code webview, or in a dashboard frame whose shim
 * stands in for the webview API, it talks through `acquireVsCodeApi()`. In a
 * web app's iframe it talks to the parent window, and takes the theme from the
 * URL fragment (see `fragmentTheme`). The web page's head applies it already;
 * a page built without that script gets it here.
 */
import { frameHost, vscodeHost, type Host } from '../../host';
import { applyHostTheme, followVscodeScheme } from '../../theme';
import type { ChartInMessage, ChartOutMessage } from '../messages';
import { fragmentTheme } from './fragmentTheme';

export function pageHost(): Host<ChartOutMessage, ChartInMessage> {
  if (typeof (window as { acquireVsCodeApi?: unknown }).acquireVsCodeApi === 'function') {
    followVscodeScheme();
    return vscodeHost();
  }
  applyHostTheme(fragmentTheme());
  return frameHost({ origin: location.origin });
}
