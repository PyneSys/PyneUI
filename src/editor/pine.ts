/**
 * Pine Script for CodeMirror: a lexical tokenizer and a highlight style.
 *
 * The tokenizer knows the language's words and shapes, not its builtins: a call is
 * coloured as a call and a namespace (`ta.`, `strategy.`) as a namespace, whatever
 * its name. The language server adds the meaning (diagnostics, completion, hover).
 */
import {
  HighlightStyle, LanguageSupport, StreamLanguage, syntaxHighlighting, type StreamParser,
} from '@codemirror/language';
import { tags } from '@lezer/highlight';

const KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'switch', 'break', 'continue', 'return',
  'var', 'varip', 'const', 'simple', 'series', 'type', 'enum', 'method',
  'import', 'export', 'as', 'and', 'or', 'not', 'to', 'by', 'in',
]);

const TYPES = new Set([
  'int', 'float', 'bool', 'string', 'color', 'label', 'line', 'box', 'table',
  'linefill', 'polyline', 'array', 'matrix', 'map', 'void',
]);

const ATOMS = new Set(['true', 'false', 'na']);

interface PineState {
  /** The last token was a `.`: the next name is a member */
  afterDot: boolean;
}

/** The tokenizer, exported for tests */
export const pineStreamParser: StreamParser<PineState> = {
  name: 'pine',

  startState: () => ({ afterDot: false }),

  copyState: (state) => ({ ...state }),

  token(stream, state) {
    if (stream.eatSpace()) return null;

    const afterDot = state.afterDot;
    state.afterDot = false;

    // `//@version=6` and the other compiler annotations
    if (stream.match(/^\/\/\s*@[A-Za-z_]+/)) {
      stream.skipToEnd();
      return 'meta';
    }
    if (stream.match('//')) {
      stream.skipToEnd();
      return 'comment';
    }

    const quote = stream.peek();
    if (quote === '"' || quote === "'") {
      stream.next();
      let escaped = false;
      for (let ch = stream.next(); ch !== undefined && ch !== null; ch = stream.next()) {
        if (ch === quote && !escaped) break;
        escaped = !escaped && ch === '\\';
      }
      return 'string';
    }

    if (stream.match(/^#[0-9a-fA-F]{8}\b/) || stream.match(/^#[0-9a-fA-F]{6}\b/)) return 'color';
    if (stream.match(/^(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?/)) return 'number';

    if (stream.match(/^[A-Za-z_][A-Za-z0-9_]*/)) {
      const word = stream.current();
      if (afterDot) {
        return stream.match(/^\s*\(/, false) ? 'function' : 'propertyName';
      }
      if (KEYWORDS.has(word)) return 'keyword';
      if (ATOMS.has(word)) return 'atom';
      if (stream.match(/^\s*\(/, false)) return 'function';
      if (stream.peek() === '.') return 'namespace';
      if (TYPES.has(word)) return 'typeName';
      return 'variableName';
    }

    if (stream.eat('.')) {
      state.afterDot = true;
      return 'punctuation';
    }
    if (stream.match(/^(?::=|=>|==|!=|>=|<=|\+=|-=|\*=|\/=|%=|[-+*/%=<>?:])/)) return 'operator';

    stream.next();
    return 'punctuation';
  },

  tokenTable: {
    function: tags.function(tags.variableName),
    namespace: tags.namespace,
    color: tags.color,
  },

  languageData: {
    commentTokens: { line: '//' },
  },
};

export const pineLanguage = StreamLanguage.define(pineStreamParser);

/**
 * The script colours, for Pine and for Pyne code highlighted as Python, from
 * `--pe-syntax-*` CSS variables the host sets for its light and dark scheme. They are not `--pc-*` tokens: VS Code has no CSS variables for syntax
 * colours, and PyneIDE edits in VS Code's own editor. The fallbacks suit a light page.
 */
export const scriptHighlightStyle = HighlightStyle.define([
  { tag: tags.keyword, color: 'var(--pe-syntax-keyword, #7c3aed)' },
  { tag: [tags.typeName, tags.namespace], color: 'var(--pe-syntax-type, #0f766e)' },
  { tag: tags.function(tags.variableName), color: 'var(--pe-syntax-function, #1d4ed8)' },
  { tag: tags.propertyName, color: 'var(--pe-syntax-property, #1e40af)' },
  { tag: [tags.number, tags.atom, tags.color], color: 'var(--pe-syntax-constant, #b45309)' },
  { tag: tags.string, color: 'var(--pe-syntax-string, #15803d)' },
  { tag: tags.comment, color: 'var(--pe-syntax-comment, #6b7280)' },
  { tag: tags.meta, color: 'var(--pe-syntax-meta, #9a3412)' },
  { tag: tags.operator, color: 'var(--pe-syntax-operator, inherit)' },
]);

/**
 * @returns Pine Script support for a CodeMirror editor: the language and its colours
 */
export function pine(): LanguageSupport {
  return new LanguageSupport(pineLanguage, syntaxHighlighting(scriptHighlightStyle));
}
