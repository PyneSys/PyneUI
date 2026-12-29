/**
 * The user's style of a script: what the settings form's Style tab edits, the
 * host keeps with the script's other settings, and the chart draws. The script
 * does not run again for it.
 *
 * The chart page tells what a script's plots let the user set (`styleTargets`),
 * since only it knows the colors that arrived; the form shows them, and the host
 * hands the edited style back to the chart (`styles`).
 */
import type { PlotMetaRecord } from './records';

/** One color of a plot the user can replace. */
export interface StyleColor {
  /** What the replacement is kept under. It holds the script's own color, so one
   * that an input sets still follows the input after the user replaced another. */
  key: string;
  label: string;
  /** The script's own color, `#RRGGBBAA` */
  color: string;
}

/** A plot as the Style tab offers it. A field that is absent cannot be set. */
export interface StylePlot {
  /** The plot's id in the script, without a dashboard script's prefix */
  id: string;
  title: string;
  kind: PlotMetaRecord['kind'];
  /** False: the script keeps it off the chart (`display.none`) until the user shows it */
  visible: boolean;
  colors: StyleColor[];
  /** The script computes more colors than can be listed */
  computed?: boolean;
  linewidth?: number;
  /** The style of a line plot, the glyph of a shape */
  style?: string;
  trackprice?: boolean;
  /** An hline's */
  linestyle?: string;
  price?: number;
  /** A shape's or a character's */
  location?: string;
}

/** What the user changed on a plot; an absent field keeps the script's own. */
export interface PlotStyle {
  visible?: boolean;
  /** Replacement colors by `StyleColor.key`, `#RRGGBBAA` */
  colors?: Record<string, string>;
  linewidth?: number;
  style?: string;
  trackprice?: boolean;
  linestyle?: string;
  price?: number;
  location?: string;
}

/** What the user changed on a script. */
export interface ScriptStyle {
  /** The decimals of its values */
  precision?: number;
  /** False: its values are left out of the status line */
  statusLine?: boolean;
  /** By plot id */
  plots?: Record<string, PlotStyle>;
}

/** The fields of a plot, apart from its visibility and colors. */
export const PLOT_STYLE_FIELDS = ['linewidth', 'style', 'trackprice', 'linestyle', 'price', 'location'] as const;

/** A color as `#RRGGBBAA`, upper case; undefined for anything else. */
export function fullColor(color: unknown): string | undefined {
  if (typeof color !== 'string' || !/^#([0-9a-f]{6}|[0-9a-f]{8})$/i.test(color)) return undefined;
  return (color.length === 7 ? `${color}FF` : color).toUpperCase();
}

/**
 * The style without what equals the script's own. A plot or a color that
 * `plots` does not list is kept: it may come back with another input value.
 */
export function changedStyle(plots: StylePlot[], style: ScriptStyle): ScriptStyle {
  const out: ScriptStyle = {};
  if (style.precision !== undefined) out.precision = style.precision;
  if (style.statusLine === false) out.statusLine = false;
  const own = new Map(plots.map((plot) => [plot.id, plot]));
  const changed: Record<string, PlotStyle> = {};
  for (const id of Object.keys(style.plots ?? {}).sort()) {
    const plot = own.get(id);
    const from = style.plots?.[id] ?? {};
    const to: PlotStyle = {};
    if (from.visible !== undefined && from.visible !== (plot?.visible ?? true)) to.visible = from.visible;
    const colors = Object.entries(from.colors ?? {})
      .filter(([key, color]) => fullColor(color) !== plot?.colors.find((own) => own.key === key)?.color)
      .sort(([a], [b]) => (a < b ? -1 : 1));
    if (colors.length) to.colors = Object.fromEntries(colors);
    for (const field of PLOT_STYLE_FIELDS) {
      if (from[field] !== undefined && from[field] !== plot?.[field]) Object.assign(to, { [field]: from[field] });
    }
    if (Object.keys(to).length) changed[id] = to;
  }
  if (Object.keys(changed).length) out.plots = changed;
  return out;
}
