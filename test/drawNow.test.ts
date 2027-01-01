import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trackFrames } from '../src/chart/page/drawNow.ts';

/** A window whose frames come only when told, as those of a hidden tab never do. */
function hiddenWindow() {
  const frames = new Map<number, FrameRequestCallback>();
  let last = 0;
  const win = {
    requestAnimationFrame: (callback: FrameRequestCallback) => {
      last += 1;
      frames.set(last, callback);
      return last;
    },
    cancelAnimationFrame: (id: number) => void frames.delete(id),
  } as unknown as Window;
  const frame = () => {
    const due = [...frames.values()];
    frames.clear();
    due.forEach((callback) => callback(0));
  };
  return { win, frame, frames };
}

test('what waits for a frame is drawn without one, and only once', async () => {
  const { win, frame, frames } = hiddenWindow();
  const drawNow = trackFrames(win);
  const drawn: string[] = [];
  win.requestAnimationFrame(() => {
    drawn.push('layout');
    // Queued work may ask for the next frame too
    void Promise.resolve().then(() => win.requestAnimationFrame(() => drawn.push('canvas')));
  });
  await drawNow();
  assert.deepEqual(drawn, ['layout', 'canvas']);
  assert.equal(frames.size, 0);
  frame();
  assert.deepEqual(drawn, ['layout', 'canvas']);
});

test('a cancelled frame is not drawn, and a real frame still is', async () => {
  const { win, frame } = hiddenWindow();
  const drawNow = trackFrames(win);
  const drawn: string[] = [];
  win.cancelAnimationFrame(win.requestAnimationFrame(() => drawn.push('cancelled')));
  win.requestAnimationFrame(() => drawn.push('frame'));
  frame();
  await drawNow();
  assert.deepEqual(drawn, ['frame']);
});

test('an animation does not hold the picture up', async () => {
  const { win } = hiddenWindow();
  const drawNow = trackFrames(win);
  let steps = 0;
  const step = () => {
    steps += 1;
    win.requestAnimationFrame(step);
  };
  win.requestAnimationFrame(step);
  await drawNow();
  assert.ok(steps > 1 && steps < 100);
});
