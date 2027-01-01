import assert from 'node:assert/strict';
import { test } from 'node:test';
import { barAt, placeView, type BarPlot } from '../src/chart/page/barView.ts';

/** 1000 bars, 10 ms apart, the first of them bar 50; 800 px wide, 80 px of it free beside the newest bar */
const PLOT: BarPlot = {
  bars: Array.from({ length: 1000 }, (_, n) => ({ timestamp: 5000 + n * 10 })),
  barBase: 50, width: 800, rightOffset: 80, limit: { min: 1, max: 50 },
};

test('a time belongs to the bar open then', () => {
  assert.equal(barAt(PLOT.bars, 5000), 0);
  assert.equal(barAt(PLOT.bars, 5019), 1);
  assert.equal(barAt(PLOT.bars, 5020), 2);
  assert.equal(barAt(PLOT.bars, 1), 0);
  assert.equal(barAt(PLOT.bars, 1e9), 999);
});

test('the bar asked for is in the middle', () => {
  // 100 bars of 8 px: 50 of them right of the bar
  assert.deepEqual(placeView(PLOT, { bar: 550, bars: 100 }, 6), { barSpace: 8, right: 550 });
  assert.deepEqual(placeView(PLOT, { time: 10000, bars: 100 }, 6), { barSpace: 8, right: 550 });
  // The zoom stays when none is asked for
  assert.deepEqual(placeView(PLOT, { bar: 550 }, 4), { barSpace: undefined, right: 600 });
});

test('no number of bars is lost to rounding', () => {
  for (let bars = 16; bars <= 400; bars += 1) {
    assert.equal(placeView(PLOT, { bar: 550, bars }, 6).right, 500 + Math.floor(bars / 2), `${bars} bars`);
  }
});

test('the picture is full of bars at both ends of the data', () => {
  assert.deepEqual(placeView(PLOT, { bar: 52, bars: 100 }, 6), { barSpace: 8, right: 99 });
  assert.deepEqual(placeView(PLOT, { bar: 1045, bars: 100 }, 6), { barSpace: 7.2, right: undefined });
});

test('without a bar the newest ones are shown', () => {
  assert.deepEqual(placeView(PLOT, { bars: 90 }, 6), { barSpace: 8, right: undefined });
});

test('a bar gets neither too thin nor too wide', () => {
  assert.equal(placeView(PLOT, { bar: 550, bars: 5 }, 6).barSpace, 50);
  assert.equal(placeView({ ...PLOT, bars: PLOT.bars.slice(0, 900) }, { bars: 5000 }, 6).barSpace, 1);
  // More bars than there are leave no empty room
  assert.equal(placeView({ ...PLOT, bars: PLOT.bars.slice(0, 90) }, { bars: 5000 }, 6).barSpace, 8);
});
