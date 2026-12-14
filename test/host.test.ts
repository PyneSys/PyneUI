import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connectFrame, directChannel, frameHost, vscodeHost } from '../dist/host/index.js';

/** A stand-in for a browser window: an event target that records what is posted to it. */
class FakeWindow extends EventTarget {
  posted: { data: unknown; origin: string }[] = [];
  parent: FakeWindow;

  constructor(parent?: FakeWindow) {
    super();
    this.parent = parent ?? this;
  }

  postMessage(data: unknown, origin: string): void {
    this.posted.push({ data, origin });
  }
}

/** Dispatches a `message` event on `target`, as the browser does after a `postMessage`. */
function receive(target: FakeWindow, data: unknown, origin: string, source: FakeWindow): void {
  const event = new Event('message');
  Object.assign(event, { data, origin, source });
  target.dispatchEvent(event);
}

const asWindow = (win: FakeWindow) => win as unknown as Window;
const APP = 'https://app.pynesys.io';

test('frameHost wraps outgoing messages and sends them to the parent origin', () => {
  const parent = new FakeWindow();
  const child = new FakeWindow(parent);
  const host = frameHost({ origin: APP, key: 'a', win: asWindow(child) });
  host.post({ type: 'ready', protocol: 1 });
  assert.deepEqual(parent.posted, [
    { data: { pyneUi: { key: 'a', message: { type: 'ready', protocol: 1 } } }, origin: APP },
  ]);
});

test('frameHost takes only enveloped messages from the parent, origin and key', () => {
  const parent = new FakeWindow();
  const child = new FakeWindow(parent);
  const stranger = new FakeWindow();
  const got: unknown[] = [];
  const stop = frameHost({ origin: APP, key: 'a', win: asWindow(child) }).onMessage((m) => got.push(m));

  receive(child, { pyneUi: { key: 'a', message: 1 } }, APP, parent);
  receive(child, { pyneUi: { key: 'a', message: 2 } }, 'https://evil.example', parent);
  receive(child, { pyneUi: { key: 'a', message: 3 } }, APP, stranger);
  receive(child, { pyneUi: { key: 'b', message: 4 } }, APP, parent);
  receive(child, { type: 'raw' }, APP, parent);
  receive(child, null, APP, parent);
  stop();
  receive(child, { pyneUi: { key: 'a', message: 5 } }, APP, parent);

  assert.deepEqual(got, [1]);
});

test("frameHost with origin '*' still requires the parent as source", () => {
  const parent = new FakeWindow();
  const child = new FakeWindow(parent);
  const got: unknown[] = [];
  frameHost({ origin: '*', win: asWindow(child) }).onMessage((m) => got.push(m));

  receive(child, { pyneUi: { key: '', message: 1 } }, 'vscode-webview://x', parent);
  receive(child, { pyneUi: { key: '', message: 2 } }, 'vscode-webview://x', new FakeWindow());

  assert.deepEqual(got, [1]);
});

test('connectFrame routes by frame window and key, and posts into the frame', () => {
  const page = new FakeWindow();
  const frameA = new FakeWindow(page);
  const frameB = new FakeWindow(page);
  const iframe = (win: FakeWindow) => ({ contentWindow: win }) as unknown as HTMLIFrameElement;
  const gotA: unknown[] = [];
  const gotB: unknown[] = [];
  const a = connectFrame(iframe(frameA), { origin: APP, key: 'a', win: asWindow(page), onMessage: (m) => gotA.push(m) });
  connectFrame(iframe(frameB), { origin: APP, key: 'b', win: asWindow(page), onMessage: (m) => gotB.push(m) });

  receive(page, { pyneUi: { key: 'a', message: 'from a' } }, APP, frameA);
  receive(page, { pyneUi: { key: 'b', message: 'from b' } }, APP, frameB);
  receive(page, { pyneUi: { key: 'a', message: 'b posing as a' } }, APP, frameB);
  a.post({ type: 'theme' });
  a.dispose();
  receive(page, { pyneUi: { key: 'a', message: 'after dispose' } }, APP, frameA);

  assert.deepEqual(gotA, ['from a']);
  assert.deepEqual(gotB, ['from b']);
  assert.deepEqual(frameA.posted, [{ data: { pyneUi: { key: 'a', message: { type: 'theme' } } }, origin: APP }]);
});

test('vscodeHost posts through the webview API and passes messages through unwrapped', () => {
  const win = new FakeWindow();
  const sent: unknown[] = [];
  const global = globalThis as unknown as { acquireVsCodeApi?: () => unknown };
  global.acquireVsCodeApi = () => ({ postMessage: (m: unknown) => sent.push(m) });
  try {
    const host = vscodeHost(asWindow(win));
    const got: unknown[] = [];
    host.onMessage((m) => got.push(m));
    host.post({ type: 'ready', protocol: 1 });
    receive(win, { type: 'data' }, 'vscode-webview://x', win);
    assert.deepEqual(sent, [{ type: 'ready', protocol: 1 }]);
    assert.deepEqual(got, [{ type: 'data' }]);
  } finally {
    delete global.acquireVsCodeApi;
  }
});

test('directChannel delivers both ways asynchronously and in order', async () => {
  const posted: unknown[] = [];
  const got: unknown[] = [];
  const channel = directChannel<string, string>((m) => posted.push(m));
  const stop = channel.host.onMessage((m) => got.push(m));

  channel.host.post('ready');
  channel.deliver('one');
  channel.deliver('two');
  assert.deepEqual([posted, got], [[], []]);

  await Promise.resolve();
  assert.deepEqual(posted, ['ready']);
  assert.deepEqual(got, ['one', 'two']);

  stop();
  channel.deliver('three');
  await Promise.resolve();
  assert.deepEqual(got, ['one', 'two']);
});
