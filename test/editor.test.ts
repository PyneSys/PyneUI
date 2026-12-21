import assert from 'node:assert/strict';
import { test } from 'node:test';
import { StringStream } from '@codemirror/language';
import { pineStreamParser } from '../dist/editor/index.js';

/** The tokens of one line, as [text, style] pairs, spaces left out */
function tokens(line: string): [string, string | null][] {
  const parser = pineStreamParser;
  const state = parser.startState!(4);
  const stream = new StringStream(line, 4, 4);
  const out: [string, string | null][] = [];
  while (!stream.eol()) {
    stream.start = stream.pos;
    const style = parser.token(stream, state);
    const text = stream.current();
    if (text.trim()) out.push([text, style]);
  }
  return out;
}

test('the tokenizer tells calls, namespaces and members apart', () => {
  assert.deepEqual(tokens('fast = ta.ema(close, 20)'), [
    ['fast', 'variableName'], ['=', 'operator'], ['ta', 'namespace'], ['.', 'punctuation'],
    ['ema', 'function'], ['(', 'punctuation'], ['close', 'variableName'], [',', 'punctuation'],
    ['20', 'number'], [')', 'punctuation'],
  ]);
  assert.deepEqual(tokens('plot(x, color = color.orange)').slice(-3), [
    ['.', 'punctuation'], ['orange', 'propertyName'], [')', 'punctuation'],
  ]);
});

test('the tokenizer reads keywords, types, constants, strings and comments', () => {
  assert.deepEqual(tokens('//@version=6'), [['//@version=6', 'meta']]);
  assert.deepEqual(tokens('var float x = na // note'), [
    ['var', 'keyword'], ['float', 'typeName'], ['x', 'variableName'], ['=', 'operator'],
    ['na', 'atom'], ['// note', 'comment'],
  ]);
  assert.deepEqual(tokens('s = "a \\" b" + \'c\''), [
    ['s', 'variableName'], ['=', 'operator'], ['"a \\" b"', 'string'], ['+', 'operator'], ["'c'", 'string'],
  ]);
  assert.deepEqual(tokens('c = #ff8800'), [['c', 'variableName'], ['=', 'operator'], ['#ff8800', 'color']]);
});
