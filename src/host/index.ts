/**
 * The channel between a component and whatever embeds it.
 *
 * A component never talks to VS Code, a parent page or a React tree directly. It
 * gets a `Host`, posts its outgoing messages there and listens for incoming ones.
 * Three adapters produce a `Host`:
 *
 * - `vscodeHost` inside a VS Code webview;
 * - `frameHost` inside an iframe, whose embedding page uses `connectFrame`;
 * - `directChannel` when the component is mounted straight into the embedding page.
 *
 * The type parameters are always seen from the component: `Out` is what the
 * component posts, `In` is what it receives.
 */

/** A component's channel to its embedder. */
export interface Host<Out, In> {
  post(message: Out): void;
  /** Returns a function that removes the listener. */
  onMessage(listener: (message: In) => void): () => void;
}

/**
 * The first message every component posts. `protocol` is the version of that
 * component's message contract, so an embedder can refuse a page bundle that a
 * browser or webview cache kept from an older release.
 */
export interface Ready {
  type: 'ready';
  protocol: number;
}

/**
 * Wraps every message between an iframe and its embedding page. The wrapper sets
 * these messages apart from unrelated `postMessage` traffic (browser extensions,
 * developer tools), and `key` tells apart several frames of one page.
 */
export interface Envelope {
  pyneUi: { key: string; message: unknown };
}

/** `'*'` accepts any origin; use it only where the origin is not known in advance. */
export interface FrameOptions {
  /** The origin of the other side. */
  origin: string;
  /** Tells apart several frames of one page. */
  key?: string;
  /** For tests; defaults to the global `window`. */
  win?: Window;
}

/** A message-event listener on `win`, with the function that removes it. */
function listen(win: Window, handler: (event: MessageEvent) => void): () => void {
  win.addEventListener('message', handler);
  return () => win.removeEventListener('message', handler);
}

function originMatches(actual: string, expected: string): boolean {
  return expected === '*' || actual === expected;
}

/** The message inside `data` if it is an envelope with `key`. */
function unwrap(data: unknown, key: string): { message: unknown } | undefined {
  const inner = (data as Partial<Envelope> | null)?.pyneUi;
  if (!inner || typeof inner !== 'object' || inner.key !== key) return undefined;
  return { message: inner.message };
}

function wrap(key: string, message: unknown): Envelope {
  return { pyneUi: { key, message } };
}

interface VsCodeApi {
  postMessage(message: unknown): void;
}

declare function acquireVsCodeApi(): VsCodeApi;

/**
 * The host of a component running in its own VS Code webview. VS Code allows
 * `acquireVsCodeApi()` only once per webview, so call this once per page.
 */
export function vscodeHost<Out, In>(win: Window = window): Host<Out, In> {
  const api = acquireVsCodeApi();
  return {
    post: (message) => api.postMessage(message),
    onMessage: (listener) => listen(win, (event) => listener(event.data as In)),
  };
}

/**
 * The host of a component running in an iframe. It talks to the parent window
 * only, and drops messages from any other window or origin.
 */
export function frameHost<Out, In>({ origin, key = '', win = window }: FrameOptions): Host<Out, In> {
  const parent = win.parent;
  return {
    post: (message) => parent.postMessage(wrap(key, message), origin),
    onMessage: (listener) =>
      listen(win, (event) => {
        if (event.source !== parent || !originMatches(event.origin, origin)) return;
        const found = unwrap(event.data, key);
        if (found) listener(found.message as In);
      }),
  };
}

/** The embedding page's side of a `frameHost`. */
export interface FrameConnection<In> {
  /** Sends a message to the component. */
  post(message: In): void;
  /** Stops listening to the frame. */
  dispose(): void;
}

/**
 * Connects the embedding page to the component in `frame`. Only messages posted
 * by that frame's window, from `origin`, with the same `key` reach `onMessage`.
 * Messages posted before the component's `ready` are lost, as with any iframe.
 */
export function connectFrame<Out, In>(
  frame: HTMLIFrameElement,
  { origin, key = '', win = window, onMessage }: FrameOptions & { onMessage: (message: Out) => void }
): FrameConnection<In> {
  const dispose = listen(win, (event) => {
    if (event.source !== frame.contentWindow || !originMatches(event.origin, origin)) return;
    const found = unwrap(event.data, key);
    if (found) onMessage(found.message as Out);
  });
  return {
    post: (message) => frame.contentWindow?.postMessage(wrap(key, message), origin),
    dispose,
  };
}

/** A component mounted straight into the page, and the page's side of it. */
export interface DirectChannel<Out, In> {
  /** Pass this to the component's `mount`. */
  host: Host<Out, In>;
  /** Sends a message to the component. */
  deliver(message: In): void;
}

/**
 * A channel for a directly mounted component. Both directions are delivered in a
 * microtask, like `postMessage`, so a component sees the same ordering mounted
 * directly as in a frame. Unlike `postMessage`, messages are not cloned: neither
 * side may mutate a message after sending it.
 */
export function directChannel<Out, In>(onPost: (message: Out) => void): DirectChannel<Out, In> {
  const listeners = new Set<(message: In) => void>();
  return {
    host: {
      post: (message) => queueMicrotask(() => onPost(message)),
      onMessage: (listener) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
    deliver: (message) =>
      queueMicrotask(() => {
        for (const listener of [...listeners]) listener(message);
      }),
  };
}
