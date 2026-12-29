import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlotMetaRecord } from '../src/chart/records.ts';
import { drawMarkers, plotAt } from '../dist/chart/internal.js';

type Env = NonNullable<Parameters<typeof plotAt>[0]['env']>;
type Drawn = Parameters<typeof plotAt>[0];

/** Bar `i` stands at x = 10 * i, value `v` at y = 100 - v. */
const env = (columns: (number | null)[][], over: Partial<Env> = {}): Env => ({
  ctx: {} as CanvasRenderingContext2D,
  bounding: { width: 100, height: 100 },
  xAxis: { convertToPixel: (i) => i * 10 },
  yAxis: { convertToPixel: (v) => 100 - v },
  visibleFrom: 0,
  visibleTo: columns[0].length,
  overlay: true,
  gapBar: 8,
  bars: columns[0].map((_, i) => ({
    open: 50, high: 60, low: 40, close: 50, plots: columns.map((column) => column[i]),
  })),
  colorAt: () => undefined,
  ...over,
});

/** The plots drawn, one for every column. */
const drawn = (metas: Partial<PlotMetaRecord>[], columns: (number | null)[][], over: Partial<Env> = {}): Drawn => ({
  env: env(columns, over),
  lines: metas.map((meta, plotIndex) => ({
    plotIndex, meta: { id: `p${plotIndex}`, kind: 'plot', ...meta }, staticColor: meta.color ?? '#ffffff',
  })),
  hlines: [],
  candles: [],
  markers: [],
});

test('a line is hit between its bars too, and not from afar', () => {
  const plots = drawn([{}], [[10, 30, 30]]);
  assert.equal(plotAt(plots, 5, 80)?.id, 'p0');
  assert.equal(plotAt(plots, 15, 74)?.id, 'p0');
  assert.equal(plotAt(plots, 15, 60), undefined);
});

test('the nearest of two lines wins, the upper one where they meet', () => {
  const plots = drawn([{}, {}], [[50, 50, 50], [44, 44, 50]]);
  assert.equal(plotAt(plots, 5, 51)?.id, 'p0');
  assert.equal(plotAt(plots, 5, 55)?.id, 'p1');
  assert.equal(plotAt(plots, 20, 50)?.id, 'p1');
});

test('a gap, an na color and a transparent plot are not there', () => {
  assert.equal(plotAt(drawn([{}], [[50, 50, null, null, null, 50]]), 30, 50), undefined);
  assert.equal(plotAt(drawn([{ dynamic: true }], [[50, 50]], { colorAt: () => null }), 5, 50), undefined);
  assert.equal(plotAt(drawn([{ color: '#2962FF00' }], [[50, 50]]), 5, 50), undefined);
});

test('an offset moves the line with its values', () => {
  const plots = drawn([{ offset: 2 }], [[50, 50, 80]]);
  assert.equal(plotAt(plots, 5, 50), undefined);
  assert.equal(plotAt(plots, 25, 50)?.id, 'p0');
  assert.equal(plotAt(plots, 40, 20)?.id, 'p0');
});

test('a stepline is hit on its steps and on its jumps', () => {
  const columns = [[20, 80, 80]];
  assert.equal(plotAt(drawn([{ style: 'stepline' }], columns), 10, 50)?.id, 'p0');
  assert.equal(plotAt(drawn([{ style: 'steplinebr' }], columns), 10, 50), undefined);
  assert.equal(plotAt(drawn([{ style: 'steplinebr' }], columns), 5, 80)?.id, 'p0');
});

test('a column is hit on its surface, and a line across it comes first', () => {
  const plots = drawn([{}, { style: 'columns' }], [[30, 30, 30], [60, 60, 60]]);
  assert.equal(plotAt(plots, 11, 45)?.id, 'p1');
  assert.equal(plotAt(plots, 11, 70)?.id, 'p0');
  assert.equal(plotAt(plots, 11, 30), undefined);
  // Below zero it hangs from the base
  assert.equal(plotAt(drawn([{ style: 'columns' }], [[-20, -20]]), 10, 110)?.id, 'p0');
});

test('an area is hit under its line', () => {
  const plots = drawn([{ style: 'area' }], [[40, 60, 60]]);
  assert.equal(plotAt(plots, 5, 80)?.id, 'p0');
  assert.equal(plotAt(plots, 5, 30), undefined);
});

test('an hline is hit along the bars', () => {
  const plots: Drawn = { ...drawn([], [[]]), env: env([[1, 1, 1]]), hlines: [{ id: 'h', kind: 'hline', price: 70 }] };
  assert.equal(plotAt(plots, 12, 32)?.id, 'h');
  assert.equal(plotAt(plots, 60, 32), undefined);
});

test('a script\'s own candle is hit from its high to its low', () => {
  const plots: Drawn = {
    ...drawn([], [[]]),
    env: env([[50, 50], [70, 70], [30, 30], [60, 60]]),
    candles: [{ meta: { id: 'c', kind: 'candle' }, open: 0, high: 1, low: 2, close: 3 }],
  };
  assert.equal(plotAt(plots, 12, 35)?.id, 'c');
  assert.equal(plotAt(plots, 12, 80), undefined);
});

test('a marker is hit where it was painted, its text too', () => {
  const ctx = { fillText() {}, measureText: () => ({ width: 30 }) } as unknown as CanvasRenderingContext2D;
  const markers: Drawn['markers'] = [];
  drawMarkers(env([[0, 1]], { ctx }), [
    { plotIndex: 0, meta: { id: 'm', kind: 'shape', color: '#ff0000', text: 'Buy', size: 'normal' } },
  ], markers);
  const plots: Drawn = { lines: [], hlines: [], candles: [], markers };
  // Above the bar's high at y = 40, the text above the shape
  assert.equal(plotAt(plots, 10, 27)?.id, 'm');
  assert.equal(plotAt(plots, 22, 13)?.id, 'm');
  assert.equal(plotAt(plots, 22, 27), undefined);
  assert.equal(plotAt(plots, 0, 40), undefined);
});
