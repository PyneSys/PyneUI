/**
 * Reconstructs per-bar dynamic plot colors from the bridge's sparse
 * only-on-change `colors` deltas. Each channel keeps its change list in
 * bar-index space; `colorAt` answers "what color at bar i" as the last
 * change at or before i, so consumers carry values forward exactly like
 * the pynecore viz stream intends.
 */
import type { ColorDeltaRow, ColorEnc } from '../records';

interface Channel {
  /** Bar indices of changes, ascending (deltas arrive in bar order). */
  idx: number[];
  enc: ColorEnc[];
  /** Monotonic lookup cursor — calc iterates bar indices ascending, so
   * lookups are amortized O(1); a backwards jump rescans from the start. */
  cursor: number;
  /** The distinct colors that arrived, by element of the value (0 for a single
   * color); undefined once there are more than `MAX_SEEN`. */
  seen: Map<number, string[] | undefined>;
}

/** How many colors of a channel are told apart. */
const MAX_SEEN = 8;

export class ColorTrack {
  private channels = new Map<string, Channel>();
  /** A live tick's colors: every dynamic channel at the forming bar, over the
   * committed changes, until the next tick or the bar's close. */
  private provisional: { barIndex: number; colors: Record<string, ColorEnc> } | undefined;
  /** The user's replacement of a channel's colors. */
  private recolors: ReadonlyMap<string, (enc: ColorEnc) => ColorEnc> = new Map();

  /** Replace colors on the way out; every channel not in `recolors` keeps its own. */
  setRecolors(recolors: ReadonlyMap<string, (enc: ColorEnc) => ColorEnc>): void {
    this.recolors = recolors;
  }

  /** The distinct colors that arrived on a channel, as the script sent them. */
  seen(channel: string): ReadonlyMap<number, string[] | undefined> | undefined {
    return this.channels.get(channel)?.seen;
  }

  clear(): void {
    this.channels.clear();
    this.provisional = undefined;
  }

  /** Show a tick's full color set at the forming bar; replaces the previous
   * tick's set. */
  setProvisional(barIndex: number, colors: Record<string, ColorEnc>): void {
    this.provisional = { barIndex, colors };
  }

  clearProvisional(): void {
    this.provisional = undefined;
  }

  /** The bars before index `drop` are gone: every index moves down by `drop`,
   * and a channel's color at the new first bar is the one it had there. */
  shift(drop: number): void {
    if (drop <= 0) return;
    for (const ch of this.channels.values()) {
      let after = 0;
      while (after < ch.idx.length && ch.idx[after] <= drop) after++;
      // The last change at or before the new first bar carries its color on
      const from = Math.max(0, after - 1);
      ch.idx = ch.idx.slice(from).map((index) => Math.max(0, index - drop));
      ch.enc = ch.enc.slice(from);
      ch.cursor = 0;
    }
    if (this.provisional) {
      this.provisional = { ...this.provisional, barIndex: this.provisional.barIndex - drop };
    }
  }

  /** Ingest delta rows, resolving each row's bar timestamp to a bar index.
   * The bridge guarantees a delta's bar was already delivered; rows whose
   * timestamp is unknown are dropped. Returns whether a channel got a color it
   * had not had (see `seen`). */
  addRows(rows: ColorDeltaRow[], tsToIndex: ReadonlyMap<number, number>): boolean {
    let fresh = false;
    for (const [tMs, delta] of rows) {
      const barIndex = tsToIndex.get(tMs);
      if (barIndex === undefined) continue;
      for (const key of Object.keys(delta)) fresh = this.add(key, barIndex, delta[key]) || fresh;
    }
    return fresh;
  }

  private add(channel: string, barIndex: number, enc: ColorEnc): boolean {
    let ch = this.channels.get(channel);
    if (!ch) {
      ch = { idx: [], enc: [], cursor: 0, seen: new Map() };
      this.channels.set(channel, ch);
    }
    const fresh = note(ch.seen, enc);
    const last = ch.idx.length - 1;
    if (last >= 0 && ch.idx[last] === barIndex) {
      ch.enc[last] = enc;
      return fresh;
    }
    if (last >= 0 && ch.idx[last] > barIndex) return fresh;
    ch.idx.push(barIndex);
    ch.enc.push(enc);
    return fresh;
  }

  /** Last change at or before barIndex; undefined before the first change
   * (callers fall back to the meta's static color). */
  colorAt(channel: string, barIndex: number): ColorEnc | undefined {
    const enc = this.sentAt(channel, barIndex);
    return enc === undefined ? undefined : this.recolors.get(channel)?.(enc) ?? enc;
  }

  private sentAt(channel: string, barIndex: number): ColorEnc | undefined {
    const p = this.provisional;
    if (p && p.barIndex === barIndex && Object.prototype.hasOwnProperty.call(p.colors, channel)) {
      return p.colors[channel];
    }
    const ch = this.channels.get(channel);
    if (!ch || ch.idx.length === 0 || ch.idx[0] > barIndex) return undefined;
    let c = Math.min(ch.cursor, ch.idx.length - 1);
    if (ch.idx[c] > barIndex) c = 0;
    while (c + 1 < ch.idx.length && ch.idx[c + 1] <= barIndex) c++;
    ch.cursor = c;
    return ch.enc[c];
  }
}

/** Adds a value's colors to those seen; returns whether that changed them. */
function note(seen: Channel['seen'], enc: ColorEnc): boolean {
  let fresh = false;
  const values = Array.isArray(enc) ? enc : [enc];
  for (let i = 0; i < values.length; i++) {
    const color = values[i];
    if (typeof color !== 'string') continue;
    const list = seen.get(i);
    if (list ? list.includes(color) : seen.has(i)) continue;
    fresh = true;
    if (!list) seen.set(i, [color]);
    else if (list.length < MAX_SEEN) list.push(color);
    else seen.set(i, undefined);
  }
  return fresh;
}
