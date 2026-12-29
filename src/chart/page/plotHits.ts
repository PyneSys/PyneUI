/**
 * Which plot is under the pointer. The canvas knows no elements, so the
 * pointer is compared with what the last paint drew: lines, steps, points and
 * hlines by their distance, markers by the boxes they were painted in, and
 * columns, candles and areas by their surface. Fills and backgrounds never
 * count: they cover so much of the pane that a click there means nothing.
 */
import type { PlotMetaRecord } from '../records';
import {
  displayedValue, drawItemColor,
  type CandleItem, type MarkerDrawEnv, type MarkerHit, type PlotDrawItem,
} from './plotStyles';

/** How far beside a line the pointer still counts as on it, in pixels. */
const REACH = 5;
/** The least half width of a column under the pointer: thin ones are hard to hit. */
const MIN_HALF_COLUMN = 3;

/** What a pane's plot layers painted last. */
export interface DrawnPlots {
  /** The axes and bars of the last paint; none before the first one. */
  env?: MarkerDrawEnv;
  /** The plots with one value a bar, in paint order. */
  lines: PlotDrawItem[];
  hlines: PlotMetaRecord[];
  candles: CandleItem[];
  markers: MarkerHit[];
}

/** Whether a color paints anything: neither na nor fully transparent. */
function paints(color: string | null): boolean {
  return color !== null && !/^#[0-9a-f]{6}00$/i.test(color);
}

function distanceToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / length));
  return Math.hypot(px - x1 - t * dx, py - y1 - t * dy);
}

/** The plot at a point of the pane, in the pane's own pixels. The nearest line
 * wins, and any line wins over the surface it runs across. */
export function plotAt(drawn: DrawnPlots, x: number, y: number): PlotMetaRecord | undefined {
  for (let i = drawn.markers.length - 1; i >= 0; i--) {
    const box = drawn.markers[i];
    if (x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height) return box.meta;
  }
  const { env } = drawn;
  if (!env) return undefined;

  const barX = (barIndex: number): number => env.xAxis.convertToPixel(barIndex);
  const barY = (value: number): number => env.yAxis.convertToPixel(value);
  const slot = Math.abs(barX(1) - barX(0)) || 1;
  const center = (x - barX(0)) / slot;
  const total = env.bars.length;

  let nearest: PlotMetaRecord | undefined;
  let nearestDistance = REACH;
  // The later one of two lines on top of each other is painted above
  const offer = (meta: PlotMetaRecord, distance: number): void => {
    if (distance > nearestDistance) return;
    nearest = meta;
    nearestDistance = distance;
  };

  for (const meta of drawn.hlines) {
    if (meta.price === undefined || !paints(meta.color ?? '')) continue;
    if (x < barX(0) || x > barX(total - 1)) continue;
    offer(meta, Math.abs(y - barY(meta.price)) - (meta.linewidth ?? 1) / 2);
  }

  for (const item of drawn.lines) {
    const { meta, plotIndex } = item;
    if (meta.style === 'histogram' || meta.style === 'columns') continue;
    const width = meta.linewidth ?? 1;
    const size = meta.style === 'circles' ? Math.max(2, width + 1) : meta.style === 'cross' ? 4 + width : width / 2;
    const reach = (REACH + size) / slot + 1;
    const from = Math.max(0, Math.floor(center - reach));
    const to = Math.min(total - 1 + Math.max(0, meta.offset ?? 0), Math.ceil(center + reach));
    for (let i = from; i <= to; i++) {
      const value = displayedValue(env, meta, plotIndex, i);
      if (value === null || !paints(drawItemColor(env, item, i))) continue;
      const x1 = barX(i);
      const y1 = barY(value);
      if (meta.style === 'circles' || meta.style === 'cross') {
        offer(meta, Math.hypot(x - x1, y - y1) - size);
        continue;
      }
      const next = displayedValue(env, meta, plotIndex, i + 1);
      const x2 = barX(i + 1);
      if (meta.style === 'stepline' || meta.style === 'steplinebr') {
        // A run's last bar gets half a step
        offer(meta, distanceToSegment(x, y, x1, y1, next === null ? (x1 + x2) / 2 : x2, y1) - size);
        if (meta.style === 'stepline' && next !== null) {
          offer(meta, distanceToSegment(x, y, x2, y1, x2, barY(next)) - size);
        }
      } else if (next !== null) {
        offer(meta, distanceToSegment(x, y, x1, y1, x2, barY(next)) - size);
      }
    }
  }
  if (nearest) return nearest;

  const bar = Math.round(center);
  for (let n = drawn.lines.length - 1; n >= 0; n--) {
    const item = drawn.lines[n];
    const { meta, plotIndex } = item;
    if (meta.style !== 'histogram' && meta.style !== 'columns') continue;
    const value = displayedValue(env, meta, plotIndex, bar);
    if (value === null || !paints(drawItemColor(env, item, bar))) continue;
    const half = Math.max(MIN_HALF_COLUMN, env.gapBar / (meta.style === 'histogram' ? 4 : 2));
    const base = barY(meta.histbase ?? 0);
    const tip = barY(value);
    if (Math.abs(x - barX(bar)) <= half && y >= Math.min(base, tip) - 1 && y <= Math.max(base, tip) + 1) return meta;
  }

  for (let n = drawn.candles.length - 1; n >= 0; n--) {
    const { meta, high, low } = drawn.candles[n];
    const top = displayedValue(env, meta, high, bar);
    const bottom = displayedValue(env, meta, low, bar);
    if (top === null || bottom === null) continue;
    const half = Math.max(MIN_HALF_COLUMN, env.gapBar / 2);
    if (Math.abs(x - barX(bar)) <= half && y >= barY(top) - 1 && y <= barY(bottom) + 1) return meta;
  }

  const left = Math.floor(center);
  for (let n = drawn.lines.length - 1; n >= 0; n--) {
    const item = drawn.lines[n];
    const { meta, plotIndex } = item;
    if (meta.style !== 'area' && meta.style !== 'areabr') continue;
    const a = displayedValue(env, meta, plotIndex, left);
    const b = displayedValue(env, meta, plotIndex, left + 1);
    if (a === null || b === null || !paints(drawItemColor(env, item, left))) continue;
    const edge = barY(a) + (barY(b) - barY(a)) * (center - left);
    const base = barY(meta.histbase ?? 0);
    if (y >= Math.min(edge, base) && y <= Math.max(edge, base)) return meta;
  }
  return undefined;
}
