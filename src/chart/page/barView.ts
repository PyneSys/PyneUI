/**
 * Which bars the chart shows when it is sent somewhere: the sums behind a `ChartView`.
 */
import type { ChartView } from '../messages';

/** What the sums need to know of the chart. */
export interface BarPlot {
  /** The open times of its bars, oldest first. */
  bars: readonly { timestamp: number }[];
  /** Bar index of the first of them. */
  barBase: number;
  /** Width of the plot, in pixels. */
  width: number;
  /** The space kept free right of the newest bar, in pixels. */
  rightOffset: number;
  /** The narrowest and widest a bar can be, in pixels. */
  limit: { min: number; max: number };
}

/** The position of the bar open at `time`, or of the first bar for a time before it. */
export function barAt(bars: BarPlot['bars'], time: number): number {
  let low = 0;
  let high = bars.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (bars[middle].timestamp <= time) low = middle;
    else high = middle - 1;
  }
  return low;
}

/**
 * @returns The width of a bar (undefined keeps it) and the position of the bar at the right edge
 * of the plot. Without a position the newest bar is there, with its space beside it: for a view
 * that asks for no bar, or for one near the newest.
 */
export function placeView(
  { bars, barBase, width, rightOffset, limit }: BarPlot, view: ChartView, barSpace: number,
): { barSpace: number | undefined; right: number | undefined } {
  const last = bars.length - 1;
  const asked = view.bar !== undefined ? Math.min(last, Math.max(0, view.bar - barBase))
    : view.time !== undefined ? barAt(bars, view.time) : undefined;
  const fit = (pixels: number, count: number): number =>
    Math.min(limit.max, Math.max(limit.min, pixels / Math.min(count, Math.max(1, bars.length))));
  const space = view.bars === undefined ? undefined : fit(width, view.bars);
  // A width divided by 49 bars and back gives a little less than 49
  const shown = Math.floor(width / (space ?? barSpace) + 1e-6);
  // The bar in the middle, but no empty half beside the oldest ones
  const right = asked === undefined ? last : Math.max(shown - 1, asked + Math.floor(shown / 2));
  if (right < last) return { barSpace: space, right };
  return { barSpace: view.bars === undefined ? undefined : fit(width - rightOffset, view.bars), right: undefined };
}
