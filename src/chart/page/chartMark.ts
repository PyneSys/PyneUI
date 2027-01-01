/**
 * The mark on a part of the chart the host shows the user: a band over its bars with a label, which
 * takes the mark away when it is clicked.
 */
import type { ChartMark } from '../messages';
import { barAt } from './barView';

/** What the mark is drawn from. */
export interface MarkPlace {
  /** The middle of its first and last bar, in pixels. */
  from: number;
  to: number;
  /** The width of a bar. */
  barWidth: number;
  /** The size of the pane. */
  width: number;
  height: number;
}

/** The thinnest band that is still seen, in pixels. */
const LEAST_WIDTH = 6;
/** The room below the label, in pixels: it is at the bottom, as the legend is at the top. */
const LABEL_BOTTOM = 8;
/** The room between the label's text and its edges, and the edges of the pane. */
const LABEL_PADDING = 7;
const LABEL_MARGIN = 4;
/** The size of its text. */
export const LABEL_SIZE = 12;

/**
 * @returns The open times of the mark's first and last bar, or undefined when none of its bars is
 * on the chart: a live chart drops its oldest ones.
 */
export function markedBars(
  bars: readonly { timestamp: number }[], { from, to = from }: ChartMark,
): { from: number; to: number } | undefined {
  if (!bars.length || to < bars[0].timestamp) return undefined;
  return { from: bars[barAt(bars, from)].timestamp, to: bars[barAt(bars, to)].timestamp };
}

/** What the label says: it takes the mark away when clicked, and shows that. */
export function markText(label: string): string {
  return `${label}  ×`;
}

/**
 * The figures of the mark: its band, and its label, the only one of them that takes clicks.
 *
 * @param text What the label says, and its width in pixels.
 */
export function markFigures(
  place: MarkPlace, { text, textWidth }: { text: string; textWidth: number }, color: string, fill: string, textColor: string,
) {
  const { from, to, barWidth, height } = place;
  const middle = (from + to) / 2;
  const width = Math.max(LEAST_WIDTH, to - from + barWidth);
  const left = middle - width / 2;
  const right = left + width;
  const figures: { type: string; attrs: object; styles: object; ignoreEvent?: boolean }[] = [
    { type: 'rect', attrs: { x: left, y: 0, width, height }, styles: { style: 'fill', color: fill }, ignoreEvent: true },
    ...[left, right].map((x) => ({
      type: 'line',
      attrs: { coordinates: [{ x, y: 0 }, { x, y: height }] },
      styles: { color, size: 1, style: 'dashed', dashedValue: [4, 3] },
      ignoreEvent: true,
    })),
  ];
  if (right < 0 || left > place.width) return figures;
  // Over the part of the band that is in sight
  const seen = (Math.max(0, left) + Math.min(place.width, right)) / 2;
  const room = textWidth / 2 + LABEL_PADDING + LABEL_MARGIN;
  const x = Math.min(Math.max(seen, room), Math.max(room, place.width - room));
  figures.push({
    type: 'text',
    attrs: { x, y: height - LABEL_BOTTOM, text, align: 'center', baseline: 'bottom' },
    styles: {
      style: 'fill', color: textColor, size: LABEL_SIZE, backgroundColor: color, borderRadius: 3,
      paddingLeft: LABEL_PADDING, paddingTop: 4, paddingRight: LABEL_PADDING, paddingBottom: 4,
    },
  });
  return figures;
}
