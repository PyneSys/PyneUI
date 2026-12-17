/**
 * The language server's semantic tokens in a CodeMirror editor: what each name means
 * (a built-in variable, a namespace, a function the script declares), drawn over the
 * lexical colours of `pine()` once the server has analysed the text.
 * `@codemirror/lsp-client` does not ask for them itself.
 */
import { LSPPlugin, type LSPClientExtension } from '@codemirror/lsp-client';
import { StateEffect, type Extension, type Text } from '@codemirror/state';
import {
  Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate,
} from '@codemirror/view';

/** The token types and modifiers the client understands */
const TOKEN_TYPES = [
  'namespace', 'type', 'enum', 'enumMember', 'parameter', 'variable', 'property', 'function', 'method',
];
const TOKEN_MODIFIERS = ['declaration', 'defaultLibrary'];

/** How long the editor waits after an edit before it asks again; the server waits as well */
const DELAY_MS = 250;

/** The names behind the numbers of the server's tokens, from its capabilities */
export interface SemanticTokensLegend {
  tokenTypes: string[];
  tokenModifiers: string[];
}

/** One token as a range of the document and the classes that colour it */
export interface SemanticToken {
  from: number;
  to: number;
  classes: string;
}

/**
 * Reads the server's tokens: five numbers each, the line and column relative to the
 * previous token, the length in UTF-16 code units, the type and the modifier bits.
 * A token outside the document is left out.
 *
 * @param data - The server's numbers
 * @param legend - The server's legend
 * @param doc - The document the tokens were made for
 * @returns The tokens in document order, each with a `cm-pine-<type>` class and one
 * `cm-pine-<modifier>` class per modifier
 */
export function decodeSemanticTokens(data: number[], legend: SemanticTokensLegend, doc: Text): SemanticToken[] {
  const tokens: SemanticToken[] = [];
  let line = 0;
  let column = 0;
  for (let i = 0; i + 4 < data.length; i += 5) {
    const [deltaLine, deltaColumn, length, type, modifiers] = data.slice(i, i + 5);
    line += deltaLine;
    column = deltaLine ? deltaColumn : column + deltaColumn;
    if (line >= doc.lines) break;
    const text = doc.line(line + 1);
    const from = text.from + column;
    const to = from + length;
    const typeName = legend.tokenTypes[type];
    if (!typeName || to > text.to) continue;
    const classes = [`cm-pine-${typeName}`];
    legend.tokenModifiers.forEach((name, bit) => {
      if (modifiers & (1 << bit)) classes.push(`cm-pine-${name}`);
    });
    tokens.push({ from, to, classes: classes.join(' ') });
  }
  return tokens;
}

/** Tells the plugin's editor that new tokens arrived */
const tokensArrived = StateEffect.define<null>();

const marks = new Map<string, Decoration>();

function mark(classes: string): Decoration {
  let decoration = marks.get(classes);
  if (!decoration) {
    decoration = Decoration.mark({ class: classes });
    marks.set(classes, decoration);
  }
  return decoration;
}

/** Asks the server for the tokens after the editor opens and after each pause in typing */
class SemanticTokensPlugin {
  decorations: DecorationSet = Decoration.none;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Counts the requests, so only the answer to the latest one is drawn */
  private asked = 0;
  private destroyed = false;

  constructor(readonly view: EditorView) {
    this.schedule(0);
  }

  update(update: ViewUpdate): void {
    if (!update.docChanged) return;
    // Until the next answer, the tokens move with the text around them
    this.decorations = this.decorations.map(update.changes);
    this.schedule(DELAY_MS);
  }

  destroy(): void {
    this.destroyed = true;
    if (this.timer !== null) clearTimeout(this.timer);
  }

  private schedule(delay: number): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.request();
    }, delay);
  }

  private async request(): Promise<void> {
    const plugin = LSPPlugin.get(this.view);
    if (!plugin) return;
    const { client } = plugin;
    const asked = ++this.asked;
    try {
      await client.initializing;
    } catch {
      return;
    }
    // A server without semantic tokens is left alone
    const provider = client.serverCapabilities?.semanticTokensProvider;
    if (this.destroyed || asked !== this.asked || !provider?.full) return;
    client.sync();
    const doc = this.view.state.doc;
    let result: { data: number[] } | null;
    try {
      result = await client.request<{ textDocument: { uri: string } }, { data: number[] } | null>(
        'textDocument/semanticTokens/full',
        { textDocument: { uri: plugin.uri } },
      );
    } catch {
      return;
    }
    // An answer for text that has changed since is dropped; the change asks again
    if (this.destroyed || asked !== this.asked || this.view.state.doc !== doc || !result) return;
    const tokens = decodeSemanticTokens(result.data, provider.legend, doc);
    this.decorations = Decoration.set(tokens.map((t) => mark(t.classes).range(t.from, t.to)));
    this.view.dispatch({ effects: tokensArrived.of(null) });
  }
}

/** The tokens' selectors, each with the syntax colour's span the editor may draw inside its mark */
const colouring = (...selectors: string[]): string =>
  selectors.flatMap((selector) => [selector, `${selector} > span`]).join(', ');

/**
 * The colours of the tokens, from the same `--pe-syntax-*` variables as
 * `scriptHighlightStyle`. A built-in variable (`close`, `color.red`) takes the colour
 * of constants; the script's own variables and parameters take the text colour, also
 * where the lexical colours guessed otherwise (`p` of `p.price` is no namespace).
 */
const semanticTheme = EditorView.baseTheme({
  [colouring('.cm-pine-variable', '.cm-pine-parameter')]: { color: 'inherit' },
  [colouring('.cm-pine-namespace', '.cm-pine-type', '.cm-pine-enum')]: { color: 'var(--pe-syntax-type, #0f766e)' },
  [colouring('.cm-pine-function', '.cm-pine-method')]: { color: 'var(--pe-syntax-function, #1d4ed8)' },
  [colouring('.cm-pine-property', '.cm-pine-enumMember')]: { color: 'var(--pe-syntax-property, #1e40af)' },
  [colouring('.cm-pine-variable.cm-pine-defaultLibrary')]: { color: 'var(--pe-syntax-constant, #b45309)' },
});

/**
 * Semantic tokens for a client of the Pine language server: the capability the
 * client announces, and the editor part that asks for the tokens and draws them.
 *
 * @returns The client extension
 */
export function semanticTokens(): LSPClientExtension {
  const editor: Extension = [
    ViewPlugin.fromClass(SemanticTokensPlugin, { decorations: (plugin) => plugin.decorations }),
    semanticTheme,
  ];
  return {
    clientCapabilities: {
      textDocument: {
        semanticTokens: {
          requests: { full: true },
          tokenTypes: TOKEN_TYPES,
          tokenModifiers: TOKEN_MODIFIERS,
          formats: ['relative'],
          overlappingTokenSupport: false,
          multilineTokenSupport: false,
        },
      },
    },
    editorExtension: editor,
  };
}
