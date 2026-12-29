/**
 * Where a script's output is drawn: on the price pane, on a pane below it, or
 * nowhere. A chart of one script has at most one such pane. A dashboard chart
 * merges several scripts and gives each one that is not an overlay a pane (and
 * so a y-axis) of its own: the merged start lists them top to bottom (`panes`),
 * and the plot metas and drawings name theirs (`pane`).
 */
import type { PlotMetaRecord } from '../records';

export const PRICE_PANE_ID = 'candle_pane';
const PLOTS_PANE_ID = 'pyne_plots_pane';
export const VOLUME_PANE_ID = 'pyne_volume_pane';

/** Kinds the chart can currently render (everything else is hidden). */
const RENDERABLE_KINDS = new Set([
  'plot',
  'shape',
  'char',
  'hline',
  'arrow',
  'bgcolor',
  'candle',
  'bar',
  'barcolor',
  'fill',
]);

/** Whether a plot's `display` covers a chart location. Pine's display.* is a
 * set of locations: a plot shows only where its set says. No `display` is
 * Pine's default, display.all; the single-name form comes from
 * pynecore < 6.12.1. */
export function displayIn(display: PlotMetaRecord['display'], place: string): boolean {
  if (display === undefined) return true;
  if (Array.isArray(display)) return display.includes(place);
  return display === 'all' || display === place;
}

/** The chart locations of `display.all`. */
const EVERYWHERE = ['pane', 'data_window', 'price_scale', 'status_line', 'pine_screener'];

/** A `display` without the status line. */
export function withoutStatusLine(display: PlotMetaRecord['display']): string[] {
  return EVERYWHERE.filter((place) => place !== 'status_line' && displayIn(display, place));
}

/** The chart's id of a script's own pane; without a name, of the only one. */
export function scriptPaneId(pane?: string): string {
  return pane === undefined ? PLOTS_PANE_ID : `${PLOTS_PANE_ID}:${pane}`;
}

/** The pane a plot or a drawing belongs to, whether it shows there or not. */
export function homePaneId(
  item: { force_overlay?: boolean; pane?: string } | undefined,
  scriptOverlay: boolean
): string {
  return item?.force_overlay || scriptOverlay ? PRICE_PANE_ID : scriptPaneId(item?.pane);
}

/** The pane a plot renders in; undefined = not rendered at all. A key without
 * a meta (pynecore < 6.6) follows the script-level `overlay=`, and so does an
 * hline, which has no force_overlay. */
export function plotPaneId(
  meta: PlotMetaRecord | undefined,
  scriptOverlay: boolean
): string | undefined {
  if (meta && (!RENDERABLE_KINDS.has(meta.kind) || !displayIn(meta.display, 'pane'))) return undefined;
  return homePaneId(meta, scriptOverlay);
}

/** The pane whose status line shows a plot that is NOT drawn there — a
 * display holding status_line without pane (Pine's
 * `display.status_line + display.data_window`, for instance). Undefined for
 * every other plot. Only value-carrying line plots qualify: markers and
 * candles have no single status-line value. */
export function statusPaneId(
  meta: PlotMetaRecord | undefined,
  scriptOverlay: boolean
): string | undefined {
  if (!meta || meta.kind !== 'plot' || displayIn(meta.display, 'pane')) return undefined;
  if (!displayIn(meta.display, 'status_line')) return undefined;
  return homePaneId(meta, scriptOverlay);
}

/** The pane a fill renders in: the one its two plots (or hlines) are drawn on.
 * Only the fill's own display hides it; like in TradingView, one between plots
 * that are not drawn themselves still shows. */
export function fillPaneId(
  fill: PlotMetaRecord,
  first: PlotMetaRecord | undefined,
  second: PlotMetaRecord | undefined,
  scriptOverlay: boolean
): string | undefined {
  if (plotPaneId(fill, scriptOverlay) === undefined) return undefined;
  if (!first) return homePaneId(fill, scriptOverlay);
  return plotPaneId(first, scriptOverlay) ??
    (second && plotPaneId(second, scriptOverlay)) ??
    homePaneId(first, scriptOverlay);
}

/** Highest declared precision among the pane's members (fallback when none
 * of them declares one). */
export function panePrecision(
  metas: Array<PlotMetaRecord | undefined>,
  fallback: number
): number {
  let p = -1;
  for (const m of metas) {
    if (typeof m?.precision === 'number') p = Math.max(p, m.precision);
  }
  return p >= 0 ? p : fallback;
}

/** The height of a pane below the price while there is room for it. */
const PANE_HEIGHT = 100;
/** The least height of a pane, the price's too; KLineChart's own limit. */
const MIN_PANE_HEIGHT = 30;
/** The part of the chart several panes may take from the price together. */
const PANES_SHARE = 0.6;

/**
 * The heights of the panes below the price.
 * @param ids The panes
 * @param dragged The heights the user set, by pane; they win while they fit
 * @param available The height the price and the panes share
 * @param shrink Whether the panes give way to the price on a low chart
 */
export function paneHeights(
  ids: string[],
  dragged: ReadonlyMap<string, number>,
  available: number,
  shrink: boolean
): Map<string, number> {
  if (!shrink) return new Map(ids.map((id) => [id, dragged.get(id) ?? PANE_HEIGHT]));
  const even = Math.min(PANE_HEIGHT, Math.max(MIN_PANE_HEIGHT, Math.floor((available * PANES_SHARE) / ids.length)));
  const wanted = ids.map((id) => dragged.get(id) ?? even);
  const total = wanted.reduce((sum, height) => sum + height, 0);
  const scale = Math.min(1, Math.max(0, available - MIN_PANE_HEIGHT) / total);
  return new Map(ids.map((id, i) => [id, Math.max(MIN_PANE_HEIGHT, Math.floor(wanted[i] * scale))]));
}
