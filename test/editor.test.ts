import assert from 'node:assert/strict';
import { test } from 'node:test';
import { StringStream } from '@codemirror/language';
import { pineStreamParser, workerTransport } from '../dist/editor/index.js';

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
