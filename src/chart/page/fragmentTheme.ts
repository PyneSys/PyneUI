/**
 * The theme a web host passes in the URL fragment as JSON:
 *
 *   chart.html#{"scheme":"dark","vars":{"editor-background":"#171E1B", ...}}
 */
import type { HostTheme } from '../../theme';

export function fragmentTheme(): HostTheme {
  try {
    const parsed = JSON.parse(decodeURIComponent(location.hash.slice(1)) || '{}') as Partial<HostTheme>;
    return { scheme: parsed.scheme === 'dark' ? 'dark' : 'light', vars: parsed.vars ?? {} };
  } catch {
    return { scheme: 'light', vars: {} };
  }
}
