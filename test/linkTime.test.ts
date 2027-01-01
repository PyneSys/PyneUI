import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LinkScale, periodLength } from '../dist/chart/internal.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const at = (text: string): number => Date.parse(`${text}Z`);
const bars = (...times: number[]) => times.map((timestamp) => ({ timestamp }));
const every = (from: number, step: number, count: number) =>
  bars(...Array.from({ length: count }, (_, n) => from + n * step));

const MONDAY = at('2026-11-16T00:00');

test('a timeframe has a length', () => {
  assert.equal(periodLength('5'), 300_000);
  assert.equal(periodLength('240'), 4 * HOUR);
  assert.equal(periodLength('30S'), 30_000);
  assert.equal(periodLength('D'), DAY);
  assert.equal(periodLength('1W'), 7 * DAY);
});

test('a place is at the same moment on a chart of another timeframe', () => {
  const slow = new LinkScale(every(MONDAY, 4 * HOUR, 12), '240', 'UTC');
  const fast = new LinkScale(every(MONDAY, HOUR / 4, 192), '15', 'UTC');
  // The end of the third 4-hour bar is the end of the 48th bar of 15 minutes
  assert.deepEqual(slow.momentAt(3), { time: MONDAY + 12 * HOUR });
  assert.equal(fast.positionOf(slow.momentAt(3)!), 48);
  assert.equal(fast.positionOf(slow.momentAt(2.5)!), 40);
  assert.equal(slow.positionOf(fast.momentAt(40)!), 2.5);
});

test('a place off the bars', () => {
  const scale = new LinkScale(every(MONDAY, HOUR, 10), '60', 'UTC');
  assert.equal(scale.momentAt(10.5), undefined);
  assert.deepEqual(scale.momentAt(-3), { time: MONDAY });
  assert.equal(scale.positionOf({ time: MONDAY - 1 }), -1);
  assert.equal(scale.positionOf({ time: MONDAY + DAY }), 10);
  assert.equal(new LinkScale([], '60', 'UTC').momentAt(0), undefined);
});

test('a bar does not last over the weekend', () => {
  const friday = at('2026-11-13T21:00');
  const closed = new LinkScale(bars(friday, MONDAY, MONDAY + HOUR), '60', 'UTC');
  const open = new LinkScale(every(friday, HOUR, 80), '60', 'UTC');
  assert.deepEqual(closed.momentAt(1), { time: friday + HOUR });
  assert.equal(open.positionOf(closed.momentAt(1)!), 1);
  // On Saturday the closed market is at the end of its Friday
  assert.equal(closed.positionOf({ time: friday + DAY }), 1);
});

test('a bar points at the first bar that opens during it, or at the one it is in', () => {
  const slow = new LinkScale(every(MONDAY, 4 * HOUR, 12), '240', 'UTC');
  const fast = new LinkScale(every(MONDAY, HOUR / 4, 192), '15', 'UTC');
  assert.equal(fast.barOf(slow.spanOf(2)!), 32);
  assert.equal(slow.barOf(fast.spanOf(32)!), 2);
  assert.equal(slow.barOf(fast.spanOf(47)!), 2);
  assert.equal(slow.barOf({ from: { time: MONDAY - 2 }, to: { time: MONDAY - 1 } }), undefined);
  assert.equal(slow.spanOf(12), undefined);
  // A market that opens in the middle of the other one's bar
  const late = new LinkScale(every(MONDAY + 2.5 * HOUR, HOUR / 4, 20), '15', 'UTC');
  assert.equal(late.barOf(slow.spanOf(0)!), 0);
});

test('daily charts meet at the trading day', () => {
  // Forex days open at 17:00 New York the evening before, a share's at 09:30
  const forex = new LinkScale(every(at('2026-11-15T22:00'), DAY, 5), '1D', 'America/New_York');
  const share = new LinkScale(every(at('2026-11-16T14:30'), DAY, 5), 'D', 'America/New_York');
  for (let day = 0; day < 5; day += 1) {
    assert.equal(share.barOf(forex.spanOf(day)!), day);
    assert.equal(forex.barOf(share.spanOf(day)!), day);
    assert.equal(forex.positionOf(share.momentAt(day + 1)!), day + 1);
  }
  // A week starts with its Monday
  const week = new LinkScale(bars(at('2026-11-08T22:00'), at('2026-11-15T22:00')), '1W', 'America/New_York');
  assert.equal(week.barOf(share.spanOf(0)!), 1);
  assert.equal(share.barOf(week.spanOf(1)!), 0);
  // With a chart of hours it is the moment that counts
  const hours = new LinkScale(every(at('2026-11-16T00:00'), HOUR, 48), '60', 'UTC');
  assert.equal(share.barOf(hours.spanOf(20)!), 0);
  assert.equal(hours.barOf(share.spanOf(0)!), 15);
});

test('the scale follows the bars', () => {
  const live = every(MONDAY, HOUR, 3);
  const scale = new LinkScale(live, '60', 'UTC');
  live.push({ timestamp: MONDAY + 3 * HOUR });
  live.splice(0, 1);
  assert.equal(scale.positionOf({ time: MONDAY + 3.5 * HOUR }), 2.5);
});
