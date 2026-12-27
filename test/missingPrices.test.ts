import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CandleStyle } from 'klinecharts';
import { barLegend, barRange } from '../src/chart/page/missingPrices.ts';

const styles = { tooltip: { legend: { defaultValue: 'n/a' } } } as CandleStyle;
const legendOf = (current: Parameters<typeof barLegend>[0]['current']) =>
  barLegend({ prev: null, current, next: null }, styles).map(({ value }) => value);

test('a missing high or low leaves the price range of the other bars as it is', () => {
  assert.deepEqual(barRange(12, 10), { high: 12, low: 10 });
  for (const missing of [null, NaN]) {
    const bars = [barRange(12, 10), barRange(missing, missing), barRange(missing, 9)];
    assert.equal(Math.max(...bars.map(({ high }) => high)), 12);
    assert.equal(Math.min(...bars.map(({ low }) => low)), 9);
  }
});

test('the legend says n/a for what a bar lacks', () => {
  assert.deepEqual(
    legendOf({ timestamp: 0, open: 1, high: 2, low: 0, close: 1, volume: 0 }),
    ['{time}', '{open}', '{high}', '{low}', '{close}', '{volume}'],
  );
  assert.deepEqual(
    legendOf({ timestamp: 0, open: NaN, ...barRange(NaN, NaN), close: NaN }),
    ['{time}', 'n/a', 'n/a', 'n/a', 'n/a', 'n/a'],
  );
});
