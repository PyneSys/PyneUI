/**
 * The Pine language server in a browser: a Worker running the server's WebAssembly
 * build, and an `@codemirror/lsp-client` client talking to it.
 *
 * The server itself is not part of this package. The host passes the URL of its
 * Worker script (`pine-ls-worker.mjs`), which loads the server next to it.
 */
import { LSPClient, languageServerExtensions, type Transport } from '@codemirror/lsp-client';
import { semanticTokens } from './semanticTokens';

/** What the Pine language server reads from `initialize` */
export interface PineLsOptions {
  /** Milliseconds the server waits after an edit before it analyses (0–2000) */
  analysisDebounceMs?: number;
  /** The largest document it analyses, in bytes (64 KiB–16 MiB) */
  maxDocumentBytes?: number;
}

/**
 * Starts the server's Worker. A browser starts a Worker only from a script of the
 * page's own origin, so a module of the page's own (a `blob:` URL) imports the
 * Worker script from wherever it is served; that origin must allow the page (CORS).
 *
 * @param workerUrl - URL of `pine-ls-worker.mjs`, relative to the page or absolute
 * @returns The Worker
 */
export function startPineLs(workerUrl: string | URL): Worker {
  const absolute = new URL(workerUrl, globalThis.location?.href).href;
  const bootstrap = new Blob([`import ${JSON.stringify(absolute)};\n`], { type: 'text/javascript' });
  const url = URL.createObjectURL(bootstrap);
  try {
    return new Worker(url, { type: 'module', name: 'pine-ls' });
  } finally {
    // The Worker has taken the URL; nothing else needs it
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

/**
 * The client's transport over the server's Worker. The Worker exchanges message
 * objects, the client JSON texts.
 *
 * @param worker - The server's Worker
 * @returns The transport
 */
export function workerTransport(worker: Worker): Transport {
  const handlers = new Set<(value: string) => void>();
  let failure: string | null = null;

  worker.addEventListener('message', (event: MessageEvent) => {
    const text = JSON.stringify(event.data);
    for (const handler of handlers) handler(text);
  });
  worker.addEventListener('error', (event: ErrorEvent) => {
    failure = event.message || 'the Pine language server stopped';
  });

  return {
    send(message: string) {
      if (failure !== null) throw new Error(failure);
      worker.postMessage(JSON.parse(message));
    },
    subscribe(handler) {
      handlers.add(handler);
    },
    unsubscribe(handler) {
      handlers.delete(handler);
    },
  };
}

/**
 * A client connected to the server, with completion, hover, signature help,
 * diagnostics and the colours of the server's semantic tokens. An editor joins it
 * with `client.plugin(uri, 'pine')`.
 *
 * @param worker - The server's Worker (`startPineLs`)
 * @param options - What the server reads from `initialize`
 * @returns The client; `client.initializing` resolves once the server is ready
 */
export function pineLsClient(worker: Worker, options: PineLsOptions = {}): LSPClient {
  return new LSPClient({
    extensions: [...languageServerExtensions(), semanticTokens()],
    initializationOptions: options,
  }).connect(workerTransport(worker));
}
