/**
 * Bars without a price, as a feed or the user's own CSV file may have them. Such a bar is a gap in
 * the chart, and what it lacks is `n/a` in the legend.
 */
import type { CandleStyle, KLineData, NeighborData, Nullable, TooltipLegend } from 'klinecharts';

/**
 * The high and the low of a bar for KLineChart, which takes those of every visible bar into its
 * price range: one that is not a number would leave the whole chart empty. In place of a missing
 * one stands the value no range grows by.
 */
export function barRange(high: number | null, low: number | null): { high: number; low: number } {
  return {
    high: Number.isFinite(high) ? high as number : -Infinity,
    low: Number.isFinite(low) ? low as number : Infinity,
  };
}

/** The legend of a bar: KLineChart's own list, with `n/a` for every value the bar lacks. */
export function barLegend({ current }: NeighborData<Nullable<KLineData>>, styles: CandleStyle): TooltipLegend[] {
  return [
    { title: 'time', value: '{time}' },
    ...(['open', 'high', 'low', 'close', 'volume'] as const).map((field) => ({
      title: field,
      value: Number.isFinite(current?.[field]) ? `{${field}}` : styles.tooltip.legend.defaultValue,
    })),
  ];
}
