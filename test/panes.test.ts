import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlotMetaRecord } from '../src/chart/records.ts';
import {
  PRICE_PANE_ID, fillPaneId, homePaneId, paneHeights, plotPaneId, scriptPaneId, statusPaneId,
} from '../src/chart/page/panes.ts';
import { buildHlineFigure, plotColor } from '../dist/chart/internal.js';

const meta = (over: Partial<PlotMetaRecord> = {}): PlotMetaRecord => ({ id: 'x', kind: 'plot', ...over });
const NONE: string[] = [];

test('a plot is drawn on the price pane or on its script\'s own', () => {
  assert.equal(plotPaneId(meta(), true), PRICE_PANE_ID);
  assert.equal(plotPaneId(meta({ force_overlay: true, pane: 'rsi' }), false), PRICE_PANE_ID);
  assert.equal(plotPaneId(meta(), false), scriptPaneId());
  assert.equal(plotPaneId(undefined, false), scriptPaneId());
  assert.equal(plotPaneId(meta({ pane: 'rsi' }), false), scriptPaneId('rsi'));
  assert.notEqual(scriptPaneId('rsi'), scriptPaneId('macd'));
  assert.equal(plotPaneId(meta({ display: NONE }), false), undefined);
  assert.equal(plotPaneId(meta({ kind: 'alertcondition' as never }), false), undefined);
});

test('a drawing goes to its script\'s pane', () => {
  assert.equal(homePaneId({ pane: 'rsi' }, false), scriptPaneId('rsi'));
  assert.equal(homePaneId({ pane: 'rsi', force_overlay: true }, false), PRICE_PANE_ID);
  assert.equal(homePaneId(undefined, false), scriptPaneId());
});

test('a value shown in the status line only goes to its script\'s pane', () => {
  const status = meta({ pane: 'rsi', display: ['status_line'] });
  assert.equal(plotPaneId(status, false), undefined);
  assert.equal(statusPaneId(status, false), scriptPaneId('rsi'));
  assert.equal(statusPaneId(meta({ pane: 'rsi' }), false), undefined);
});

test('a fill follows the plot that is drawn, and shows without one', () => {
  const fill = meta({ kind: 'fill' });
  const shown = meta();
  const hidden = meta({ display: NONE });
  assert.equal(fillPaneId(fill, shown, hidden, true), PRICE_PANE_ID);
  assert.equal(fillPaneId(fill, hidden, shown, true), PRICE_PANE_ID);
  assert.equal(fillPaneId(fill, hidden, hidden, false), scriptPaneId());
  const forced = meta({ display: NONE, force_overlay: true });
  assert.equal(fillPaneId(fill, forced, forced, false), PRICE_PANE_ID);
  const own = meta({ kind: 'fill', pane: 'rsi' });
  assert.equal(fillPaneId(own, undefined, undefined, false), scriptPaneId('rsi'));
  // Between hlines the same way
  const line = (over = {}) => meta({ kind: 'hline', price: 1, pane: 'rsi', ...over });
  assert.equal(fillPaneId(own, line({ display: NONE }), line(), false), scriptPaneId('rsi'));
});

test('a fill\'s own display hides it', () => {
  assert.equal(fillPaneId(meta({ kind: 'fill', display: NONE }), meta(), meta(), true), undefined);
});

test('a plot without a color is Pine\'s blue, whatever its index', () => {
  assert.equal(plotColor(meta(), 0), '#2962FF');
  assert.equal(plotColor(meta(), 1), '#2962FF');
  assert.equal(plotColor(meta({ color: '#ff6d00ff' }), 1), '#ff6d00ff');
  // Without a meta the color is not known: the index tells the lines apart
  assert.notEqual(plotColor(undefined, 0), plotColor(undefined, 1));
});

test('an hline without a color is grey', () => {
  const color = (over = {}) => buildHlineFigure(meta({ kind: 'hline', price: 0, ...over }), 'h0', 'Zero').styles({ data: {} }).color;
  assert.equal(color(), '#808080');
  assert.equal(color({ color: '#2962ffff' }), '#2962ffff');
});

test('several panes leave room for the price on a low chart', () => {
  const heights = (ids: string[], available: number, dragged = new Map<string, number>(), shrink = true) =>
    [...paneHeights(ids, dragged, available, shrink).values()];
  assert.deepEqual(heights(['a', 'b'], 600), [100, 100]);
  assert.deepEqual(heights(['a', 'b', 'c', 'd'], 320), [48, 48, 48, 48]);
  // What the user set stays, while the price keeps its least height
  assert.deepEqual(heights(['a', 'b'], 600, new Map([['a', 250]])), [250, 100]);
  assert.deepEqual(heights(['a', 'b'], 330, new Map([['a', 500], ['b', 100]])), [250, 50]);
  // One script's pane is never shrunk
  assert.deepEqual(heights(['a'], 120, new Map(), false), [100]);
  assert.deepEqual(heights([], 300), []);
});
