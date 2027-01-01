import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markedBars, markFigures, type MarkPlace } from '../dist/chart/internal.js';

const BARS = [100, 200, 300, 400].map((timestamp) => ({ timestamp }));
const PLACE: MarkPlace = { from: 300, to: 380, barWidth: 8, width: 800, height: 400 };

const figuresAt = (place: Partial<MarkPlace>) => {
  const figures = markFigures({ ...PLACE, ...place }, { text: 'Trade 3', textWidth: 80 }, 'red', 'pink', 'white');
  return {
    band: figures[0].attrs as { x: number; width: number },
    label: figures.find(({ type }) => type === 'text')?.attrs as { x: number; text: string } | undefined,
    clickable: figures.filter(({ ignoreEvent }) => !ignoreEvent).map(({ type }) => type),
  };
};

test('a mark is on the bars open at its times', () => {
  assert.deepEqual(markedBars(BARS, { from: 250, to: 399 }), { from: 200, to: 300 });
  assert.deepEqual(markedBars(BARS, { from: 300 }), { from: 300, to: 300 });
});

test('a mark goes with the last of its bars', () => {
  assert.deepEqual(markedBars(BARS, { from: 20, to: 200 }), { from: 100, to: 200 });
  assert.equal(markedBars(BARS, { from: 20, to: 90 }), undefined);
  assert.equal(markedBars(BARS, { from: 20 }), undefined);
  assert.equal(markedBars([], { from: 20 }), undefined);
});

test('the band covers the bars, and one thin bar is still seen', () => {
  assert.deepEqual([figuresAt({}).band.x, figuresAt({}).band.width], [296, 88]);
  assert.deepEqual([figuresAt({ to: 300, barWidth: 1 }).band.x, figuresAt({ to: 300, barWidth: 1 }).band.width], [297, 6]);
});

test('only the label takes clicks, so the chart is dragged as ever', () => {
  assert.deepEqual(figuresAt({}).clickable, ['text']);
});

test('the label stays in sight with a part of the band, and goes with all of it', () => {
  assert.equal(figuresAt({}).label!.x, 340);
  assert.equal(figuresAt({ from: -2000, to: 396 }).label!.x, 200);
  assert.equal(figuresAt({ from: 2, to: 2 }).label!.x, 51);
  assert.equal(figuresAt({ from: 798, to: 798 }).label!.x, 749);
  assert.equal(figuresAt({ from: -500, to: -400 }).label, undefined);
});
