/**
 * Draws what waits for the next animation frame at once. A browser gives a hidden
 * tab no frames, so the chart there keeps the picture it had when it was hidden.
 */

/** How often drawing may ask for a further frame: an animation asks for ever more of them. */
const MOST_ROUNDS = 10;

/** Lets what is queued already run first, such as the layout of a changed chart. A timer would
 * not do: a hidden tab holds those back for up to a minute. */
function queuedDone(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(undefined);
  });
}

/**
 * Keeps track of the frames asked for in `win` from now on.
 *
 * @returns Runs the ones still waiting, and those they ask for in turn. Resolves once all is drawn.
 */
export function trackFrames(win: Window): () => Promise<void> {
  const request = win.requestAnimationFrame.bind(win);
  const cancel = win.cancelAnimationFrame.bind(win);
  const waiting = new Map<number, FrameRequestCallback>();

  win.requestAnimationFrame = (callback) => {
    const id = request((time) => {
      waiting.delete(id);
      callback(time);
    });
    waiting.set(id, callback);
    return id;
  };
  win.cancelAnimationFrame = (id) => {
    waiting.delete(id);
    cancel(id);
  };

  return async () => {
    await queuedDone();
    for (let round = 0; waiting.size && round < MOST_ROUNDS; round += 1) {
      for (const [id, callback] of [...waiting]) {
        // One of the others may have cancelled it
        if (!waiting.delete(id)) continue;
        cancel(id);
        try {
          callback(performance.now());
        } catch (error) {
          // As in a frame: it stops neither the others nor the caller
          reportError(error);
        }
      }
      await queuedDone();
    }
  };
}
