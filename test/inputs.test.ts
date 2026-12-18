import assert from 'node:assert/strict';
import { test } from 'node:test';
import { choicesOf, isReadOnly, PROPERTY_KEYS, SOURCES, typedValue, type InputSpec } from '../dist/inputs/index.js';

/** An input with every optional field empty */
function spec(fields: Partial<InputSpec>): InputSpec {
  return {
    name: 'x',
    id: null,
    type: 'int',
    title: null,
    defval: 1,
    minval: null,
    maxval: null,
    step: null,
    options: null,
    group: null,
    inline: null,
    tooltip: null,
    ...fields,
  };
}

test('an input that names a plot, or whose limits did not resolve, is read-only', () => {
  assert.equal(isReadOnly(spec({})), false);
  assert.equal(isReadOnly(spec({ fixed: true })), true);
  assert.equal(isReadOnly(spec({ unresolved: ['maxval'] })), true);
  assert.equal(isReadOnly(spec({ type: 'enum', unresolved: ['members'] })), true);
  // A presentation field does not limit the value
  assert.equal(isReadOnly(spec({ unresolved: ['title', 'group'] })), false);
  // A color has no limits to resolve
  assert.equal(isReadOnly(spec({ type: 'color', unresolved: ['options'] })), false);
});

test('a source input chooses among the builtin series', () => {
  assert.deepEqual(choicesOf(spec({ type: 'source', defval: 'close' })), [...SOURCES]);
  assert.deepEqual(choicesOf(spec({ type: 'source', options: ['close', 'open'] })), ['close', 'open']);
  assert.equal(choicesOf(spec({ type: 'string', defval: 'a' })), null);
});

test('a chosen value is typed by its input', () => {
  assert.equal(typedValue(spec({ type: 'int' }), '14'), 14);
  assert.equal(typedValue(spec({ type: 'int' }), '14.7'), 14);
  assert.equal(typedValue(spec({ type: 'float' }), '0.5'), 0.5);
  assert.equal(typedValue(spec({ type: 'price' }), '101.25'), 101.25);
  assert.equal(typedValue(spec({ type: 'time' }), '1704067200000'), 1704067200000);
  assert.equal(typedValue(spec({ type: 'string' }), '14'), '14');
  assert.equal(typedValue(spec({ type: 'enum' }), 'Fast'), 'Fast');
});

test('the Properties tab edits the strategy properties a run takes', () => {
  assert.deepEqual(
    [...PROPERTY_KEYS].sort(),
    [
      'calc_on_order_fills',
      'commission_type',
      'commission_value',
      'default_qty_type',
      'default_qty_value',
      'initial_capital',
      'margin_long',
      'margin_short',
      'process_orders_on_close',
      'pyramiding',
      'slippage',
      'spread_type',
      'use_bar_magnifier',
    ]
  );
});
