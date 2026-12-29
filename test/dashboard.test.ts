import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as dashboard from '../dist/dashboard/index.js';
import { ChartStream, isChartEvent } from '../dist/chart/index.js';

// The tests feed plain literals, as a host would: the module is used untyped
const m: any = dashboard;
const plain = (v: unknown): any => JSON.parse(JSON.stringify(v));

test('a chart goes beside another, splitting its cell', () => {
  let layout = m.insertBeside(undefined, undefined, 'a', 'horizontal');
  assert.equal(layout, 'a');
  layout = m.insertBeside(layout, 'a', 'b', 'horizontal');
  assert.deepEqual(plain(layout), { split: 'horizontal', sizes: [0.5, 0.5], children: ['a', 'b'] });
  // Same direction: a sibling in the same split, the target's share halved
  layout = m.insertBeside(layout, 'a', 'c', 'horizontal');
  assert.deepEqual(plain(layout), { split: 'horizontal', sizes: [0.25, 0.25, 0.5], children: ['a', 'c', 'b'] });
  // Other direction: the cell becomes a split
  layout = m.insertBeside(layout, 'b', 'd', 'vertical');
  assert.deepEqual(plain(layout), {
    split: 'horizontal', sizes: [0.25, 0.25, 0.5],
    children: ['a', 'c', { split: 'vertical', sizes: [0.5, 0.5], children: ['b', 'd'] }],
  });
});

test('removing a chart gives its space to the neighbours and collapses splits', () => {
  const layout = {
    split: 'horizontal', sizes: [0.5, 0.5],
    children: ['a', { split: 'vertical', sizes: [0.5, 0.5], children: ['b', 'c'] }],
  };
  assert.deepEqual(plain(m.removeFromLayout(layout, 'b')),
    { split: 'horizontal', sizes: [0.5, 0.5], children: ['a', 'c'] });
  assert.deepEqual(plain(m.removeFromLayout(m.removeFromLayout(layout, 'b'), 'a')), 'c');
  assert.equal(m.removeFromLayout('a', 'a'), undefined);
  // A nested split of the same direction merges into its parent
  const nested = {
    split: 'horizontal', sizes: [0.5, 0.5],
    children: ['a', { split: 'vertical', sizes: [0.5, 0.5],
      children: ['b', { split: 'horizontal', sizes: [0.5, 0.5], children: ['c', 'd'] }] }],
  };
  assert.deepEqual(plain(m.removeFromLayout(nested, 'b')),
    { split: 'horizontal', sizes: [0.5, 0.25, 0.25], children: ['a', 'c', 'd'] });
});

test('a chart goes before another, or before the whole layout', () => {
  assert.deepEqual(plain(m.insertBeside('a', 'a', 'b', 'vertical', true)),
    { split: 'vertical', sizes: [0.5, 0.5], children: ['b', 'a'] });
  const row = { split: 'horizontal', sizes: [0.5, 0.5], children: ['a', 'b'] };
  assert.deepEqual(plain(m.insertBeside(row, 'b', 'c', 'horizontal', true)),
    { split: 'horizontal', sizes: [0.5, 0.25, 0.25], children: ['a', 'c', 'b'] });
  assert.deepEqual(plain(m.insertBeside(row, undefined, 'c', 'horizontal', true)),
    { split: 'horizontal', sizes: [1 / 3, 1 / 3, 1 / 3], children: ['c', 'a', 'b'] });
  assert.deepEqual(plain(m.insertBeside(row, undefined, 'c', 'vertical', true)),
    { split: 'vertical', sizes: [0.5, 0.5], children: ['c', row] });
});

test('a chart moves beside another chart or an edge of the dashboard, or trades places', () => {
  const layout = {
    split: 'horizontal', sizes: [0.6, 0.4],
    children: ['a', { split: 'vertical', sizes: [0.5, 0.5], children: ['b', 'c'] }],
  };
  // Its old cell's space goes to the neighbours, it halves the target's cell
  assert.deepEqual(plain(m.moveInLayout(layout, 'a', 'c', 'bottom')),
    { split: 'vertical', sizes: [0.5, 0.25, 0.25], children: ['b', 'c', 'a'] });
  assert.deepEqual(plain(m.moveInLayout(layout, 'b', 'a', 'top')), {
    split: 'horizontal', sizes: [0.6, 0.4],
    children: [{ split: 'vertical', sizes: [0.5, 0.5], children: ['b', 'a'] }, 'c'],
  });
  // No target: an edge of the whole dashboard
  const edge = m.moveInLayout(layout, 'c', undefined, 'left');
  assert.deepEqual(plain({ ...edge, sizes: edge.sizes.map((s: number) => Math.round(s * 1000) / 1000) }),
    { split: 'horizontal', sizes: [0.333, 0.4, 0.267], children: ['c', 'a', 'b'] });
  // A swap keeps every size
  assert.deepEqual(plain(m.moveInLayout(layout, 'a', 'b', 'swap')), {
    split: 'horizontal', sizes: [0.6, 0.4],
    children: ['b', { split: 'vertical', sizes: [0.5, 0.5], children: ['a', 'c'] }],
  });
  // Onto itself, onto a chart the layout lacks, or a swap without a target: no change
  assert.equal(m.moveInLayout(layout, 'a', 'a', 'left'), layout);
  assert.equal(m.moveInLayout(layout, 'a', 'gone', 'left'), layout);
  assert.equal(m.moveInLayout(layout, 'a', undefined, 'swap'), layout);
  assert.equal(m.moveInLayout('a', 'a', undefined, 'left'), 'a');
});

test('a split is resized by its path, keeping every cell visible', () => {
  const layout = {
    split: 'horizontal', sizes: [0.5, 0.5],
    children: ['a', { split: 'vertical', sizes: [0.5, 0.5], children: ['b', 'c'] }],
  };
  const resized = m.resizeSplit(layout, [1], [0.99, 0.01]);
  assert.deepEqual(plain(resized.children[1].sizes.map((s: number) => Math.round(s * 1000) / 1000)), [0.908, 0.092]);
  assert.deepEqual(plain(m.resizeSplit(layout, [], [3, 1]).sizes), [0.75, 0.25]);
  assert.deepEqual(plain(m.resizeSplit(layout, [], [1])), plain(layout));
});

const MIN = 60_000;
const SLOT_WAIT = m.SLOT_WAIT_MS;
const TICK = m.TICK_COALESCE_MS;
const START = (over: object = {}) => ({
  e: 'start', script: '', scriptType: 'indicator', overlay: false, syminfo: {}, data: 'p@1',
  range: { from: 0, to: 0, bars: 0 }, live: { provider: 'p@1', historyTrades: false },
  outputs: { plot: '', strat: null, trades: null }, ...over,
});
const row = (t: number, close: number, plots: unknown = null, ...rest: unknown[]) => [t, close, close, close, close, 1, plots, ...rest];

function composer(ids: string[]) {
  const out: any[] = [];
  const timers: { callback: () => void; ms: number }[] = [];
  const c = new m.ChartComposer(ids.map((id: string) => ({ id })), {
    emit: (ev: unknown) => out.push(plain(ev)),
    schedule: (callback: () => void, ms: number) => timers.push({ callback, ms }),
  });
  // Runs the timers of at most `ms`, in order, and the ones they schedule
  const fire = (ms: number) => {
    for (let i = 0; i < timers.length;) {
      if (timers[i].ms <= ms) timers.splice(i, 1)[0].callback();
      else i++;
    }
  };
  return { c, out, fire };
}

test('the composer holds the history until every process is live, then merges it', () => {
  const { c, out } = composer(['fast', 'slow']);
  c.base(START({ dataOnly: true }));
  c.base({ e: 'bars', d: [row(0, 1), row(MIN, 2)] });
  c.base({ e: 'feedStatus', state: 'live', attempt: 0, offlineSeconds: null, error: null });
  c.base({ e: 'live' });
  c.slot('fast', START({ script: '/w/scripts/ema.py', overlay: true }));
  c.slot('fast', { e: 'plotKeys', keys: ['EMA'] });
  c.slot('fast', { e: 'plotMeta', metas: [{ id: 'EMA', kind: 'plot', title: 'EMA' }] });
  c.slot('fast', { e: 'bars', d: [row(0, 1, [10]), row(MIN, 2, [11])] });
  c.slot('fast', { e: 'live' });
  assert.equal(out.length, 0, 'nothing before the last process is live');
  c.slot('slow', START({ scriptType: 'strategy', initialCapital: 1000 }));
  c.slot('slow', { e: 'plotKeys', keys: ['EMA'] });
  c.slot('slow', { e: 'bars', d: [row(0, 1, [20], 1000, null), row(MIN, 2, [21], 1001, null)] });
  c.slot('slow', { e: 'live' });

  assert.deepEqual(out.map((ev) => ev.e),
    ['start', 'plotKeys', 'plotMeta', 'plotKeys', 'bars', 'live', 'feedStatus']);
  const start = out[0];
  assert.equal(start.scriptType, 'strategy');
  assert.equal(start.initialCapital, 1000);
  assert.equal(start.dataOnly, undefined);
  assert.equal(start.overlay, false);
  assert.equal(start.scriptTitle, 'fast, slow');
  assert.deepEqual(out[3].keys, ['fast: EMA', 'slow: EMA']);
  assert.deepEqual(out[2].metas, [{ id: 'fast: EMA', kind: 'plot', title: 'fast: EMA', script: 'fast', force_overlay: true }]);
  assert.deepEqual(out[4].d, [row(0, 1, [10, 20], 1000, null), row(MIN, 2, [11, 21], 1001, null)]);
});

test('a chart without scripts is the base stream, marked data only', () => {
  const { c, out } = composer([]);
  c.base(START({ dataOnly: true }));
  c.base({ e: 'bars', d: [row(0, 1)] });
  c.base({ e: 'live' });
  assert.equal(out[0].dataOnly, true);
  assert.deepEqual(out[1], { e: 'bars', d: [row(0, 1, [])] });
});

function liveComposer(ids = ['a']) {
  const { c, out, fire } = composer(ids);
  c.base(START());
  c.base({ e: 'bars', d: [row(0, 1)] });
  c.base({ e: 'live' });
  for (const id of ids) {
    c.slot(id, START());
    c.slot(id, { e: 'plotKeys', keys: ['x'] });
    c.slot(id, { e: 'bars', d: [row(0, 1, [5])] });
    c.slot(id, { e: 'live' });
  }
  out.length = 0;
  return { c, out, fire };
}

test('live, a slot value waits for its bar and replaces it when it comes late', () => {
  const { c, out, fire } = liveComposer();
  // The slot closed the bar first: it goes out with the base's close
  c.slot('a', { e: 'bars', d: [row(MIN, 2, [6])] });
  assert.equal(out.length, 0);
  c.base({ e: 'bars', d: [row(MIN, 2)] });
  assert.deepEqual(out.pop(), { e: 'bars', d: [row(MIN, 2, [6])] });
  // The base closed the bar first: it waits for the slot's value
  c.base({ e: 'bars', d: [row(2 * MIN, 3)] });
  assert.equal(out.length, 0);
  c.slot('a', { e: 'bars', d: [row(2 * MIN, 3, [7])] });
  assert.deepEqual(out.pop(), { e: 'bars', d: [row(2 * MIN, 3, [7])] });
  // A value later than the wait replaces the last merged bar
  c.base({ e: 'bars', d: [row(3 * MIN, 4)] });
  fire(SLOT_WAIT);
  assert.deepEqual(out.pop(), { e: 'bars', d: [row(3 * MIN, 4, [null])] });
  c.slot('a', { e: 'bars', d: [row(3 * MIN, 4, [8])] });
  assert.deepEqual(out.pop(), { e: 'bars', d: [row(3 * MIN, 4, [8])] });
  // A value of an older bar is dropped
  c.slot('a', { e: 'bars', d: [row(MIN, 2, [99])] });
  assert.equal(out.length, 0);
});

test('live, a closed bar is held until every running slot sent it', () => {
  const { c, out } = liveComposer(['a', 'b']);
  c.base({ e: 'bars', d: [row(MIN, 2)] });
  c.slot('a', { e: 'bars', d: [row(MIN, 2, [6])] });
  assert.equal(out.length, 0, 'b has not sent the bar yet');
  c.slot('b', { e: 'bars', d: [row(MIN, 2, [7])] });
  assert.deepEqual(out, [{ e: 'bars', d: [row(MIN, 2, [6, 7])] }]);
});

test('held bars go out in order when their wait is over; a value after that is dropped', () => {
  const { c, out, fire } = liveComposer(['a', 'b']);
  c.base({ e: 'bars', d: [row(MIN, 2)] });
  c.base({ e: 'bars', d: [row(2 * MIN, 3)] });
  c.slot('a', { e: 'bars', d: [row(MIN, 2, [6]), row(2 * MIN, 3, [7])] });
  fire(TICK);
  assert.equal(out.length, 0, 'b has not sent the bars yet');
  fire(SLOT_WAIT);
  assert.deepEqual(out, [
    { e: 'bars', d: [row(MIN, 2, [6, null])] },
    { e: 'bars', d: [row(2 * MIN, 3, [7, null])] },
  ]);
  out.length = 0;
  // A value of a bar a later one followed is lost; one of the last bar replaces it
  c.slot('b', { e: 'bars', d: [row(MIN, 2, [8])] });
  assert.equal(out.length, 0);
  c.slot('b', { e: 'bars', d: [row(2 * MIN, 3, [9])] });
  assert.deepEqual(out, [{ e: 'bars', d: [row(2 * MIN, 3, [7, 9])] }]);
});

test('a slot that ends releases the bars held for it', () => {
  const { c, out } = liveComposer(['a', 'b']);
  c.base({ e: 'bars', d: [row(MIN, 2)] });
  c.slot('a', { e: 'bars', d: [row(MIN, 2, [6])] });
  assert.equal(out.length, 0);
  c.slot('b', { e: 'end', bars: 0, cancelled: false });
  assert.deepEqual(out, [{ e: 'bars', d: [row(MIN, 2, [6, null])] }]);
  out.length = 0;
  // Later bars wait only for the running slots
  c.base({ e: 'bars', d: [row(2 * MIN, 3)] });
  assert.equal(out.length, 0);
  c.slot('a', { e: 'bars', d: [row(2 * MIN, 3, [7])] });
  assert.deepEqual(out, [{ e: 'bars', d: [row(2 * MIN, 3, [7, null])] }]);
});

test('ticks of later bars wait while a closed bar is held', () => {
  const { c, out, fire } = liveComposer();
  c.base({ e: 'bars', d: [row(MIN, 2)] });
  c.base({ e: 'tick', ran: true, d: row(2 * MIN, 3, []) });
  fire(TICK);
  assert.equal(out.length, 0, 'no tick while the closed bar is held');
  c.slot('a', { e: 'bars', d: [row(MIN, 2, [6])] });
  assert.deepEqual(out.map((ev) => ev.e), ['bars']);
  fire(TICK);
  assert.deepEqual(out.map((ev) => ev.e), ['bars', 'tick']);
  assert.deepEqual(out[1], { e: 'tick', ran: false, d: row(2 * MIN, 3, [null]) });
});

test('colors and drawings wait for their bar', () => {
  const { c, out } = liveComposer();
  c.slot('a', { e: 'colors', d: [[MIN, { x: '#ff0000ff' }]] });
  c.slot('a', { e: 'drawings', d: [{ i: 1, op: 'create', obj: 'label', id: 3, s: { id: 3, x: 1, y: 2 } }] });
  assert.equal(out.length, 0);
  c.base({ e: 'bars', d: [row(MIN, 2)] });
  assert.equal(out.length, 0, 'the closed bar waits for the slot');
  c.slot('a', { e: 'bars', d: [row(MIN, 2, [6])] });
  assert.deepEqual(out.map((ev) => ev.e), ['bars', 'colors', 'drawings']);
  assert.deepEqual(out[1].d, [[MIN, { 'a: x': '#ff0000ff' }]]);
  assert.deepEqual(out[2].d, [{ i: 1, op: 'create', obj: 'label', id: 3, s: { id: 3, x: 1, y: 2, pane: 'a' } }]);
});

test('a slot whose history started a bar later is moved onto the base bar indexes', () => {
  const { c, out } = composer(['a']);
  c.base(START());
  c.base({ e: 'bars', d: [row(0, 1), row(MIN, 2), row(2 * MIN, 3)] });
  c.base({ e: 'live' });
  c.slot('a', START({ scriptType: 'strategy' }));
  c.slot('a', { e: 'plotKeys', keys: ['x'] });
  c.slot('a', { e: 'bars', d: [row(MIN, 2, [6]), row(2 * MIN, 3, [7])] });
  c.slot('a', { e: 'drawings', d: [{ i: 1, op: 'create', obj: 'line', id: 0,
    s: { x1: 0, x2: 1, xloc: 'bar_index' } }] });
  c.slot('a', { e: 'trades', d: [{ entryBar: 0, exitBar: 1 }] });
  c.slot('a', { e: 'openTrades', d: [{ entryBar: 1, exitBar: -1 }] });
  c.slot('a', { e: 'live' });
  const bars = out.find((ev) => ev.e === 'bars');
  assert.deepEqual(bars.d.map((r: unknown[]) => r[6]), [[null], [6], [7]]);
  const drawing = out.find((ev) => ev.e === 'drawings').d[0];
  assert.deepEqual([drawing.i, drawing.s.x1, drawing.s.x2], [2, 1, 2]);
  assert.deepEqual(out.find((ev) => ev.e === 'trades').d, [{ entryBar: 1, exitBar: 2 }]);
  assert.deepEqual(out.find((ev) => ev.e === 'openTrades').d, [{ entryBar: 2, exitBar: -1 }]);
});

test('an overlay script draws on the price pane, another one on its own', () => {
  const { c, out, fire } = composer(['over', 'own']);
  c.base(START());
  c.base({ e: 'bars', d: [row(0, 1)] });
  c.base({ e: 'live' });
  const line = { id: 0, x1: 0, x2: 0 };
  for (const id of ['over', 'own']) {
    c.slot(id, START({ overlay: id === 'over' }));
    c.slot(id, { e: 'bars', d: [row(0, 1)] });
    c.slot(id, { e: 'drawings', d: [
      { i: 0, op: 'create', obj: 'line', id: 0, s: line },
      { i: 0, op: 'create', obj: 'linefill', id: 1, s: { id: 1, line1_state: line, line2_state: line } },
    ] });
    c.slot(id, { e: 'live' });
  }
  const drawn = out.filter((ev) => ev.e === 'drawings').flatMap((ev) => ev.d);
  const onPrice = (obj: string) => drawn.filter((rec) => rec.obj === obj)
    .map(({ s }) => (obj === 'line' ? s : s.line1_state).force_overlay);
  assert.deepEqual(onPrice('line'), [true, undefined]);
  assert.deepEqual(onPrice('linefill'), [true, undefined]);
  const paneOf = (obj: string) => drawn.filter((rec) => rec.obj === obj)
    .map(({ s }) => (obj === 'line' ? s : s.line1_state).pane);
  assert.deepEqual(paneOf('line'), [undefined, 'own']);
  assert.deepEqual(paneOf('linefill'), [undefined, 'own']);
  // The forming bar's too
  for (const id of ['over', 'own']) {
    c.slot(id, { e: 'tick', ran: true, d: row(MIN, 2),
      drawings: [{ i: 1, op: 'update', obj: 'line', id: 0, s: line }] });
  }
  c.base({ e: 'tick', ran: true, d: row(MIN, 2) });
  fire(TICK);
  assert.deepEqual(out.pop().drawings.map((rec: any) => rec.s.force_overlay), [true, undefined]);
});

test('every script that is not an overlay gets a pane of its own, in the order of the slots', () => {
  const { c, out } = composer(['macd', 'ema', 'rsi']);
  c.base(START());
  c.base({ e: 'bars', d: [row(0, 1)] });
  c.base({ e: 'live' });
  for (const id of ['rsi', 'macd', 'ema']) {
    c.slot(id, START({ overlay: id === 'ema' }));
    c.slot(id, { e: 'plotMeta', metas: [{ id: 'x', kind: 'plot' }, { id: 'h', kind: 'hline', price: 0 }] });
    c.slot(id, { e: 'live' });
  }
  assert.deepEqual(out[0].panes, ['macd', 'rsi']);
  assert.deepEqual(out[0].scripts, ['macd', 'ema', 'rsi']);
  const metas = out.filter((ev) => ev.e === 'plotMeta').flatMap((ev) => ev.metas);
  assert.deepEqual(metas.map((meta: any) => [meta.id, meta.pane, meta.force_overlay]), [
    ['macd: x', 'macd', undefined], ['macd: h', 'macd', undefined],
    ['ema: x', undefined, true], ['ema: h', undefined, true],
    ['rsi: x', 'rsi', undefined], ['rsi: h', 'rsi', undefined],
  ]);
});

test('a tick merges the base candle with the slots ticks of the same bar', () => {
  const { c, out, fire } = liveComposer();
  c.slot('a', { e: 'tick', ran: true, d: row(MIN, 2, [8]), colors: { x: '#00ff00ff' }, drawings: [] });
  fire(TICK);
  assert.equal(out.length, 0, 'no tick before the base has one');
  c.base({ e: 'tick', ran: true, d: row(MIN, 2.5, []) });
  fire(TICK);
  assert.deepEqual(out.pop(), {
    e: 'tick', ran: true, d: row(MIN, 2.5, [8]), colors: { 'a: x': '#00ff00ff' }, drawings: [],
  });
  // The bar's close ends its ticks
  c.base({ e: 'bars', d: [row(MIN, 2.6)] });
  c.slot('a', { e: 'bars', d: [row(MIN, 2, [9])] });
  c.slot('a', { e: 'tick', ran: true, d: row(MIN, 2, [9]) });
  fire(TICK);
  assert.equal(out.filter((ev) => ev.e === 'tick').length, 0);
});

test('the ticks of a still forming last history bar go out until its live close', () => {
  const { c, out, fire } = liveComposer();
  // The history's last bar (time 0) is the downloaded partial bar: the feed goes on forming it
  c.slot('a', { e: 'tick', ran: true, d: row(0, 1.5, [7]), colors: {},
    drawings: [{ i: 0, op: 'update', obj: 'table', id: 1, s: { id: 1, cells: [] } }] });
  c.base({ e: 'tick', ran: true, d: row(0, 1.5, []) });
  fire(TICK);
  assert.deepEqual(out.pop(), {
    e: 'tick', ran: true, d: row(0, 1.5, [7]), colors: {},
    drawings: [{ i: 0, op: 'update', obj: 'table', id: 1, s: { id: 1, cells: [], pane: 'a' } }],
  });
  // Its live close ends them: a slot's late tick of the same bar is dropped
  c.base({ e: 'bars', d: [row(0, 1.6)] });
  c.slot('a', { e: 'bars', d: [row(0, 1.6, [8])] });
  c.slot('a', { e: 'tick', ran: true, d: row(0, 1.6, [8]) });
  c.base({ e: 'tick', ran: true, d: row(0, 1.6, []) });
  fire(TICK);
  assert.equal(out.filter((ev) => ev.e === 'tick').length, 0);
});

test('a live close while a slot is loading ends the ticks of its bar', () => {
  const { c, out, fire } = composer(['a']);
  c.base(START());
  c.base({ e: 'bars', d: [row(0, 1)] });
  c.base({ e: 'live' });
  // The base forms and closes the history's partial bar before the slot is live
  c.base({ e: 'tick', ran: true, d: row(0, 1.5, []) });
  c.base({ e: 'bars', d: [row(0, 1.6)] });
  c.slot('a', START());
  c.slot('a', { e: 'plotKeys', keys: ['x'] });
  c.slot('a', { e: 'bars', d: [row(0, 1.6, [5])] });
  c.slot('a', { e: 'live' });
  fire(TICK);
  assert.deepEqual(out.filter((ev) => ev.e === 'bars').at(-1).d, [row(0, 1.6, [5])]);
  assert.equal(out.filter((ev) => ev.e === 'tick').length, 0);
});

test('a slot that fails while loading is left out, the chart still goes live', () => {
  const { c, out } = composer(['a', 'b']);
  c.base(START());
  c.base({ e: 'bars', d: [row(0, 1)] });
  c.base({ e: 'live' });
  c.slot('a', { e: 'error', message: 'boom', kind: 'X', traceback: '' });
  c.slot('b', START());
  c.slot('b', { e: 'plotKeys', keys: ['y'] });
  c.slot('b', { e: 'bars', d: [row(0, 1, [3])] });
  c.slot('b', { e: 'live' });
  assert.equal(out[0].scriptTitle, 'b');
  assert.deepEqual(out.find((ev) => ev.e === 'bars').d, [row(0, 1, [3])]);
  assert.equal(c.isLive(), true);
});

test('a host passes on only the chart events of its runner', () => {
  assert.equal(isChartEvent({ e: 'bars', d: [] }), true);
  assert.equal(isChartEvent({ e: 'feedStatus' }), true);
  assert.equal(isChartEvent({ e: 'hello', protocol: 1, pid: 1 }), false);
  assert.equal(isChartEvent({ e: 'download', step: 'symbolInfo' }), false);
});

test('a chart takes any number of scripts, and no two of them share a drawing id', () => {
  const ids = Array.from({ length: 10 }, (_slot, i) => `s${i}`);
  const { c, out } = composer(ids);
  c.base(START());
  c.base({ e: 'bars', d: [row(0, 1)] });
  c.base({ e: 'live' });
  for (const id of ids) {
    c.slot(id, START());
    c.slot(id, { e: 'bars', d: [row(0, 1)] });
    c.slot(id, { e: 'drawings', d: [0, 1, 2].map((n) => ({ i: 0, op: 'create', obj: 'label', id: n, s: { id: n, x: 0, y: 1 } })) });
    c.slot(id, { e: 'live' });
  }
  const drawn = out.filter((e) => e.e === 'drawings').flatMap((e) => e.d.map((rec: { id: number }) => rec.id));
  assert.equal(drawn.length, 30);
  assert.equal(new Set(drawn).size, 30);
});

test('the stream turns events into page messages and replays the chart to a new page', () => {
  // Plain literals, as a host's runner sends them
  const stream: { apply(event: unknown): unknown[]; replay(): unknown[] } = new ChartStream() as never;
  const start = START();
  assert.deepEqual(plain(stream.apply(start)), [{ type: 'reset', start: plain(start) }]);
  stream.apply({ e: 'plotKeys', keys: ['ema'] });
  stream.apply({ e: 'bars', d: [row(0, 1), row(MIN, 2)] });
  stream.apply({ e: 'bars', d: [row(MIN, 3)] });
  stream.apply({ e: 'live' });
  assert.deepEqual(plain(stream.replay()).map((msg: { type: string }) => msg.type), ['reset', 'plotKeys', 'bars', 'live']);
  assert.deepEqual(plain(stream.replay())[2].rows.map((r: number[]) => r[4]), [1, 3]);
  assert.deepEqual(plain(stream.apply({ e: 'hello' })), []);
});

test('the stream keeps every bar until the host drops the oldest ones', () => {
  const stream: { apply(event: unknown): unknown[]; dropOldest(count: number): unknown[]; replay(): unknown[] } =
    new ChartStream() as never;
  stream.apply({ ...START(), live: { provider: 'p' } });
  const count = 30_000;
  const rows = Array.from({ length: count }, (_bar, i) => row(i * MIN, i));
  assert.deepEqual(plain(stream.apply({ e: 'bars', d: rows })).map((msg: { type: string }) => msg.type), ['bars']);
  assert.equal(plain(stream.replay()).find((msg: { type: string }) => msg.type === 'bars').rows.length, count);
  assert.deepEqual(plain(stream.dropOldest(0)), []);
  assert.deepEqual(plain(stream.dropOldest(10)), [{ type: 'barBase', base: 10 }]);
  assert.deepEqual(plain(stream.dropOldest(5)), [{ type: 'barBase', base: 15 }]);
  assert.equal(plain(stream.replay()).find((msg: { type: string }) => msg.type === 'bars').rows[0][0], 15 * MIN);
  // The newest bar stays
  assert.deepEqual(plain(stream.dropOldest(count)), [{ type: 'barBase', base: count - 1 }]);
});
