import assert from 'node:assert/strict';
import { test } from 'node:test';
import { StringStream } from '@codemirror/language';
import { Text } from '@codemirror/state';
import { decodeSemanticTokens, pineStreamParser, workerTransport } from '../dist/editor/index.js';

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

/** A stand-in for a Worker: records what is posted, delivers what the server says */
class FakeWorker extends EventTarget {
  posted: unknown[] = [];
  postMessage(data: unknown): void {
    this.posted.push(data);
  }
  say(data: unknown): void {
    const event = new Event('message');
    Object.assign(event, { data });
    this.dispatchEvent(event);
  }
  fail(message: string): void {
    const event = new Event('error');
    Object.assign(event, { message });
    this.dispatchEvent(event);
  }
}

test('the transport turns JSON texts into Worker messages and back', () => {
  const worker = new FakeWorker();
  const transport = workerTransport(worker as unknown as Worker);
  const heard: string[] = [];
  const handler = (text: string) => heard.push(text);
  transport.subscribe(handler);

  transport.send('{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}');
  assert.deepEqual(worker.posted, [{ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }]);

  worker.say({ jsonrpc: '2.0', id: 1, result: { capabilities: {} } });
  assert.deepEqual(heard.map((text) => JSON.parse(text)), [{ jsonrpc: '2.0', id: 1, result: { capabilities: {} } }]);

  transport.unsubscribe(handler);
  worker.say({ jsonrpc: '2.0', method: 'window/logMessage', params: {} });
  assert.equal(heard.length, 1);
});

test('the transport refuses to send once the Worker has failed', () => {
  const worker = new FakeWorker();
  const transport = workerTransport(worker as unknown as Worker);
  worker.fail('trap');
  assert.throws(() => transport.send('{"jsonrpc":"2.0","method":"exit"}'), /trap/);
});

test('semantic tokens become ranges of the document with their classes', () => {
  const doc = Text.of(['x = ta.ema(close, 9)', 'plot(x, "\u{1f600}", color = color.red)']);
  const legend = { tokenTypes: ['namespace', 'function', 'variable'], tokenModifiers: ['declaration', 'defaultLibrary'] };
  const data = [
    0, 0, 1, 2, 1, // x: variable, declaration
    0, 4, 2, 0, 2, // ta: namespace, built-in
    0, 3, 3, 1, 2, // ema
    1, 0, 4, 1, 2, // plot, on the next line
    0, 28, 3, 2, 2, // red, after an emoji of two code units
    0, 4, 9, 2, 0, // runs past the line's end: left out
    5, 0, 1, 2, 0, // past the document's end: left out
  ];
  const ranges = decodeSemanticTokens(data, legend, doc).map((t) => [doc.sliceString(t.from, t.to), t.classes]);
  assert.deepEqual(ranges, [
    ['x', 'cm-pine-variable cm-pine-declaration'],
    ['ta', 'cm-pine-namespace cm-pine-defaultLibrary'],
    ['ema', 'cm-pine-function cm-pine-defaultLibrary'],
    ['plot', 'cm-pine-function cm-pine-defaultLibrary'],
    ['red', 'cm-pine-variable cm-pine-defaultLibrary'],
  ]);
});
