/**
 * The scripts of a dashboard chart that are still loading, in the legend. One
 * the chart does not draw yet is a row of the price pane's: the script's id, and
 * a spinner where its values will be. The rows are an indicator without a plot,
 * so KLineChart lays them out with the other plots' rows. One that calculates
 * again keeps its own rows, with the spinner in place of the values. KLineChart writes a legend value as text, so the spinner is a text
 * of blanks that the `text` figure draws as a ring.
 */
import {
  getFigureClass, registerFigure, registerOverlay, utils,
  type Chart, type TextAttrs, type TextStyle,
} from 'klinecharts';
import type { PlotFigureSpec } from './plotStyles';

/** Two figure spaces: a value no plot has, about as wide as the ring. */
export const SPINNER_TEXT = '\u2007\u2007';
/** One turn of the ring. */
const TURN_MS = 900;
/** Time between two steps of the ring. */
const STEP_MS = 50;
const SPINNER_OVERLAY_NAME = 'PyneLegendSpinner';

/**
 * The indicator whose legend rows name the loading scripts.
 * @param ids - The scripts' ids
 * @param precision - The price pane's precision, which the indicator must not change
 * @param color - The legend's text color, read at each draw
 */
export function pendingDefinition(ids: string[], precision: number, color: () => string) {
  const datum = Object.fromEntries(ids.map((_, i) => [`w${i}`, SPINNER_TEXT]));
  return {
    name: 'PynePending',
    shortName: '',
    precision,
    figures: ids.map((id, i): PlotFigureSpec => ({
      key: `w${i}`,
      title: `${id}: `,
      type: 'none',
      styles: () => ({ color: color() }),
    })),
    calc: (bars: unknown[]) => bars.map(() => datum),
  };
}

/** Teach KLineChart's `text` figure to draw the spinner's text as a ring. */
export function registerLegendSpinner(): void {
  const Text = getFigureClass<TextAttrs | TextAttrs[], Partial<TextStyle>>('text');
  if (!Text) return;
  registerFigure<TextAttrs | TextAttrs[], Partial<TextStyle>>({
    name: 'text',
    checkEventOn: utils.checkCoordinateOnText,
    draw: (ctx, attrs, styles) => {
      if (Array.isArray(attrs) || attrs.text !== SPINNER_TEXT) {
        new Text({ name: 'text', attrs, styles }).draw(ctx);
        return;
      }
      const size = styles.size ?? 12;
      const radius = size / 2 - 1;
      const x = attrs.align === 'right' ? attrs.x - size / 2 : attrs.x + size / 2;
      const y = attrs.y + size / 2;
      const from = stillSpinner() ? -Math.PI / 2 : ((performance.now() % TURN_MS) / TURN_MS) * 2 * Math.PI;
      ctx.save();
      ctx.lineWidth = 1.5;
      ctx.lineCap = 'round';
      ctx.strokeStyle = styles.color ?? '#888';
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(x, y, radius, from, from + Math.PI / 2);
      ctx.stroke();
      ctx.restore();
    },
  });
  // Changing an overlay repaints the layer the legend is on, and nothing else
  registerOverlay({ name: SPINNER_OVERLAY_NAME, totalStep: 2, createPointFigures: () => [] });
}

function stillSpinner(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Draws a pane's legend with its spinners, and turns them, until the returned
 * callback is called.
 * @param chart - The chart, which must not be disposed before the callback
 * @param paneId - The pane with the rows
 */
export function spinLegend(chart: Chart, paneId: string): () => void {
  const id = chart.createOverlay({
    name: SPINNER_OVERLAY_NAME, paneId, points: [{ timestamp: 0, value: 0 }], lock: true, extendData: 0,
  });
  if (typeof id !== 'string') return () => undefined;
  let step = 0;
  const timer = stillSpinner()
    ? undefined
    : window.setInterval(() => chart.overrideOverlay({ id, extendData: ++step }), STEP_MS);
  return () => {
    window.clearInterval(timer);
    chart.removeOverlay({ id });
  };
}
