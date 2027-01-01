/**
 * Draws the page for a screen of another sharpness than the one it is on: a picture
 * of the chart must come out the same on every screen.
 */

/**
 * Call it before the first chart is built.
 *
 * @param win - The page's window
 * @param ratio - Picture pixels per CSS pixel
 */
export function fixPixelRatio(win: Window & typeof globalThis, ratio: number): void {
  Object.defineProperty(win, 'devicePixelRatio', { value: ratio, configurable: true });
  // The chart library sizes its canvases by the screen's own pixels where the browser tells
  // them. Without that answer it goes by the ratio above.
  const { observe } = win.ResizeObserver.prototype;
  win.ResizeObserver.prototype.observe = function (target, options) {
    if (options?.box !== 'device-pixel-content-box') observe.call(this, target, options);
  };
}
