import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ChartCellScript } from '../src/chart/messages.ts';
import { pendingScripts } from '../src/chart/page/pendingScripts.ts';

const script = (id: string, state: ChartCellScript['state']): ChartCellScript => ({ id, label: id, state });

const rows = (...ids: string[]) => new Set(ids);

test('an added script waits until the chart draws it, the ones that run do not', () => {
  const scripts = [script('ema', 'running'), script('rsi', 'loading')];
  assert.deepEqual(pendingScripts(scripts, { scripts: ['ema'] }, rows('ema')), { added: ['rsi'], reloading: [] });
  scripts[1].state = 'running';
  assert.deepEqual(pendingScripts(scripts, { scripts: ['ema', 'rsi'] }, rows('ema', 'rsi')),
    { added: [], reloading: [] });
});

test('a drawn script that calculates again waits in its own legend rows', () => {
  const scripts = [script('ema', 'loading'), script('rsi', 'running')];
  assert.deepEqual(pendingScripts(scripts, { scripts: ['ema', 'rsi'] }, rows('ema', 'rsi')),
    { added: [], reloading: ['ema'] });
  // One that only draws has no row to show it in
  assert.deepEqual(pendingScripts(scripts, { scripts: ['ema', 'rsi'] }, rows('rsi')), { added: ['ema'], reloading: [] });
});

test('a script that runs before the others are in still waits', () => {
  assert.deepEqual(pendingScripts([script('ema', 'running'), script('rsi', 'loading')], {}, rows()),
    { added: ['ema', 'rsi'], reloading: [] });
});

test('a stopped script does not wait', () => {
  assert.deepEqual(pendingScripts([script('ema', 'error')], {}, rows()), { added: [], reloading: [] });
  assert.deepEqual(pendingScripts([script('ema', 'error')], { scripts: ['ema'] }, rows('ema')),
    { added: [], reloading: [] });
});
