/**
 * The time two linked charts share: how a place on one chart's bars is found on another's, whatever
 * their timeframes and trading hours are.
 *
 * A place is a position counted in bars: 12.5 is the middle of bar 12. Charts of bars shorter than a
 * day meet at the same moment. Two charts of daily or longer bars meet at the same trading day
 * instead: Monday's forex bar opens on Sunday evening, before Monday's bar of a share.
 */
import type { LinkMoment, LinkSpan } from '../messages';
import { createBarTimeFormatter, isDayPeriod } from './barTime';

const DAY_MS = 86_400_000;

/** How long a bar of a timeframe in TradingView's format (`5`, `1D`, `W`) lasts at most, in ms. */
export function periodLength(period: unknown): number {
  const match = /^(\d*)([SDWM]?)$/i.exec(String(period ?? ''));
  const unit = { S: 1000, D: DAY_MS, W: 7 * DAY_MS, M: 31 * DAY_MS }[match?.[2].toUpperCase() ?? 'D'] ?? 60_000;
  return (Number(match?.[1]) || 1) * unit;
}

/** The bars of a chart as places in time. The array may grow or lose its oldest bars meanwhile. */
export class LinkScale {
  private readonly bars: readonly { timestamp: number }[];
  private readonly length: number;
  /** The trading day a time belongs to, at midnight UTC; only for bars of a day or longer. */
  private readonly dayOf: ((time: number) => number) | undefined;

  constructor(bars: readonly { timestamp: number }[], period: unknown, timezone: unknown) {
    this.bars = bars;
    this.length = periodLength(period);
    if (isDayPeriod(period)) {
      const format = createBarTimeFormatter(timezone, period);
      this.dayOf = (time) => Date.parse(format(time));
    }
  }

  private start(index: number, byDay: boolean): number {
    const time = this.bars[index].timestamp;
    return byDay && this.dayOf ? this.dayOf(time) : time;
  }

  /** A bar ends where the next one starts, but does not last over a break in trading. */
  private end(index: number, byDay: boolean): number {
    const end = this.start(index, byDay) + this.length;
    return index + 1 < this.bars.length ? Math.min(end, this.start(index + 1, byDay)) : end;
  }

  /** The last bar that starts at `key` or before it; -1 when there is none. */
  private lastFrom(key: number, byDay: boolean): number {
    let low = -1;
    let high = this.bars.length - 1;
    while (low < high) {
      const middle = Math.floor((low + high + 1) / 2);
      if (this.start(middle, byDay) <= key) low = middle;
      else high = middle - 1;
    }
    return low;
  }

  /** The moment of a place; undefined right of the newest bar. Between two bars it is the end of
   * the first one: what a chart shows left of that place is over by then. */
  momentAt(position: number): LinkMoment | undefined {
    if (!this.bars.length || position > this.bars.length) return undefined;
    const index = Math.max(0, Math.ceil(position) - 1);
    const part = Math.max(0, position - index);
    const at = (byDay: boolean): number => {
      const start = this.start(index, byDay);
      return start + part * (this.end(index, byDay) - start);
    };
    return this.dayOf ? { time: at(false), day: at(true) } : { time: at(false) };
  }

  /** The place of a moment: negative before the first bar, the number of bars after the newest. */
  positionOf(moment: LinkMoment): number {
    const byDay = this.dayOf !== undefined && moment.day !== undefined;
    const key = byDay ? moment.day! : moment.time;
    const index = this.lastFrom(key, byDay);
    if (index < 0) return -1;
    const start = this.start(index, byDay);
    return index + Math.min(1, (key - start) / (this.end(index, byDay) - start));
  }

  /** The time a bar takes. */
  spanOf(index: number): LinkSpan | undefined {
    if (!this.bars[index]) return undefined;
    const from: LinkMoment = { time: this.start(index, false) };
    const to: LinkMoment = { time: this.end(index, false) };
    if (this.dayOf) {
      from.day = this.start(index, true);
      to.day = this.end(index, true);
    }
    return { from, to };
  }

  /** The bar that belongs to another chart's bar: the first one that opens during it, else the one
   * open at its start, or the last one before it while this market was closed. */
  barOf({ from, to }: LinkSpan): number | undefined {
    const byDay = this.dayOf !== undefined && from.day !== undefined && to.day !== undefined;
    const start = byDay ? from.day! : from.time;
    const end = byDay ? to.day! : to.time;
    const index = this.lastFrom(start, byDay);
    if (index >= 0 && this.start(index, byDay) === start) return index;
    if (index + 1 < this.bars.length && this.start(index + 1, byDay) < end) return index + 1;
    return index < 0 ? undefined : index;
  }
}
