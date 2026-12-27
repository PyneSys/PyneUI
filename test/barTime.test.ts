import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBarTimeFormatter, isDayPeriod } from '../src/chart/page/barTime.ts';

const at = (time: string) => Date.parse(`${time}:00Z`);

test('a daily bar is named by its trading day, not by the evening it opened', () => {
  const forex = createBarTimeFormatter('America/New_York', '1D');
  // Monday opens on Sunday, 17:00 New York, in winter and in summer
  assert.equal(forex(at('2026-12-20T22:00')), '2026-12-21');
  assert.equal(forex(at('2026-07-12T21:00')), '2026-07-13');
  assert.equal(createBarTimeFormatter('America/New_York', '1D')(at('2026-12-23T14:30')), '2026-12-23');
  assert.equal(createBarTimeFormatter('UTC', '1D')(at('2026-12-23T00:00')), '2026-12-23');
  assert.equal(createBarTimeFormatter('Asia/Tokyo', 'D')(at('2026-12-23T00:00')), '2026-12-23');
});

test('weeks and months are named by their first trading day', () => {
  assert.equal(createBarTimeFormatter('America/New_York', '1W')(at('2026-12-20T22:00')), '2026-12-21');
  assert.equal(createBarTimeFormatter('America/New_York', '1M')(at('2026-11-30T22:00')), '2026-12-01');
});

test('a shorter bar has its opening time in the symbol\'s timezone', () => {
  assert.equal(createBarTimeFormatter('America/New_York', '60')(at('2026-12-20T22:00')), '2026-12-20 17:00');
  assert.equal(createBarTimeFormatter('Nowhere/Else', '60')(at('2026-12-20T22:00')), '2026-12-20 22:00');
  assert.equal(createBarTimeFormatter(undefined, '10S')(at('2026-12-20T22:00') + 10_000), '2026-12-20 22:00:10');
});

test('the timeframes of a day or longer are told from the rest', () => {
  assert.deepEqual(['1D', 'D', '3D', '1W', 'M', '240', '10S', '', undefined].map(isDayPeriod),
    [true, true, true, true, true, false, false, false, false]);
});
