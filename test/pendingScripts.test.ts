import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChartCellScript } from '../src/chart/messages.ts';
import { pendingScripts } from '../src/chart/page/pendingScripts.ts';

const script = (id: string, state: ChartCellScript['state']): ChartCellScript => ({ id, label: id, state });

test('an added script waits until the chart draws it, the ones drawn already do not', () => {
  // A chart whose scripts all start again keeps the values it shows
  const scripts = [script('ema', 'loading'), script('rsi', 'loading')];
  assert.deepEqual(pendingScripts(scripts, { scripts: ['ema'] }), ['rsi']);
  assert.deepEqual(pendingScripts(scripts, { scripts: ['ema', 'rsi'] }), []);
});

test('a script that runs before the others are in still waits', () => {
  assert.deepEqual(pendingScripts([script('ema', 'running'), script('rsi', 'loading')], {}), ['ema', 'rsi']);
});

test('a stopped script does not wait', () => {
  assert.deepEqual(pendingScripts([script('ema', 'error')], {}), []);
});
