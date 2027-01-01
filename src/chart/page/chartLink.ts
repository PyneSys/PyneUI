/**
 * A dashboard's charts move together and point at the same bar. The chart the user moves or points
 * on tells the others, through the dashboard page; they follow without telling anyone.
 *
 * Linked charts keep the same moment at the same place: at their right edge, or, after a click on a
 * bar, where each of them shows that bar. Each chart keeps its own zoom, as the same dates do not
 * fit on charts of different timeframes; only charts of the same timeframe zoom together. The
 * crosshair follows on every chart, linked or not.
 */
import type { Chart } from 'klinecharts';

import type { ChartLink, ChartViewLink } from '../messages';
import { LinkScale } from './linkTime';

/** The chart as the link sees it. */
export interface LinkTarget {
  chart: Chart;
  bars: readonly { timestamp: number }[];
  /** TradingView's period and the symbol's timezone. */
  period: string;
  timezone: unknown;
  /** What has the same one shares its prices. */
  symbol: string;
  /** All of the history is in: only then does the view belong to the user. */
  ready: boolean;
}

export interface ChartLinkHooks {
  target(): LinkTarget | undefined;
  post(link: ChartLink): void;
  /** Whether the chart moves with the others; undefined where there is no other chart. */
  linked(): boolean | undefined;
  /** The bar another chart points at, or undefined when it no longer does. */
  onPointed(index: number | undefined): void;
  /** The others are at a time before the chart's first bar, or no longer are. */
  onNoBars(noBars: boolean): void;
  pricePane: string;
  /** The narrowest and widest a bar can be, in pixels. */
  barSpaceLimit: { min: number; max: number };
}

/** Out of the pane: the crosshair's horizontal line is not seen there. */
const NO_LINE_Y = -1000;

type CrosshairLink = Extract<ChartLink, { kind: 'crosshair' }>;

export class ChartLinker {
  private readonly hooks: ChartLinkHooks;
  private scale: { bars: unknown; period: string; scale: LinkScale } | undefined;
  /** How far from the right edge the shared moment is, in pixels, since a click on a bar. */
  private focusRight: number | undefined;
  /** Where the linked charts are. */
  private view: ChartViewLink | undefined;
  /** The others moved while this chart was loading. */
  private behind = false;
  /** The chart moves, but not by the user. */
  private quiet = 0;
  private wasLinked: boolean | undefined;
  private frame: number | undefined;
  private moved = false;
  private pointed = false;
  /** Where the user points. */
  private pointer: { x: number; y: number; paneId: string } | undefined;
  /** What another chart points at. */
  private pointedAt: CrosshairLink | undefined;

  constructor(hooks: ChartLinkHooks) {
    this.hooks = hooks;
  }

  // --- The user's chart --------------------------------------------------------

  /** Follow what the user does on a new chart. */
  attach(chart: Chart): void {
    const moved = (): void => {
      if (this.quiet) return;
      this.hooks.onNoBars(false);
      this.moved = true;
      if (this.pointer) this.pointed = true;
      this.schedule();
    };
    chart.subscribeAction('onScroll', moved);
    chart.subscribeAction('onZoom', moved);
    chart.subscribeAction('onCrosshairChange', (data) => {
      const { x, y, paneId } = (data ?? {}) as { x?: number; y?: number; paneId?: string };
      if (x === undefined || y === undefined || paneId === undefined) return;
      this.pointer = { x, y, paneId };
      this.pointedAt = undefined;
      this.pointed = true;
      this.schedule();
    });
  }

  /** Move the chart without taking the others along. */
  quietly(move: () => void): void {
    this.quiet++;
    try {
      move();
    } finally {
      this.quiet--;
    }
  }

  /** The pointer left the chart. */
  leave(): void {
    if (!this.pointer) return;
    this.pointer = undefined;
    this.pointed = true;
    this.schedule();
  }

  /** The user goes back to the newest bar: the charts meet at their right edges again. */
  toNewest(): void {
    this.focusRight = undefined;
  }

  /** The user clicked on the bar at `x`: the others show it too. */
  reveal(x: number): void {
    const target = this.ready();
    const width = target && this.width(target);
    if (!target || !width || x >= width || !this.hooks.linked()) return;
    const at = this.scaleOf(target).momentAt(this.positionAt(target, x));
    if (!at) return;
    this.focusRight = width - x;
    this.sendView(at, true);
  }

  private schedule(): void {
    this.frame ??= requestAnimationFrame(() => {
      this.frame = undefined;
      // The view first: the others find the crosshair's place on it
      if (this.moved) this.tellView();
      if (this.pointed) this.tellCrosshair();
      this.moved = false;
      this.pointed = false;
    });
  }

  private tellView(): void {
    const target = this.ready();
    const width = target && this.width(target);
    if (!target || !width || !this.hooks.linked()) return;
    if (this.focusRight === undefined && this.newestInSight(target)) {
      this.sendView(null, false);
      return;
    }
    const at = this.scaleOf(target).momentAt(this.positionAt(target, width - (this.focusRight ?? 0)));
    if (!at) this.focusRight = undefined;
    this.sendView(at ?? null, false);
  }

  private sendView(at: ChartViewLink['at'], reveal: boolean): void {
    const target = this.ready();
    if (!target) return;
    const barSpace = target.chart.getBarSpace().bar;
    const width = this.width(target);
    this.view = {
      kind: 'view', at, focus: this.focusRight !== undefined, period: target.period, barSpace,
      gap: at || !width ? undefined : (this.positionAt(target, width) - target.bars.length) * barSpace,
    };
    this.hooks.post(reveal ? { ...this.view, reveal } : this.view);
  }

  private tellCrosshair(): void {
    const target = this.ready();
    if (!target) return;
    const { pointer } = this;
    const index = pointer ? Math.ceil(this.positionAt(target, pointer.x)) - 1 : -1;
    const bar = this.scaleOf(target).spanOf(index) ?? null;
    let price: number | undefined;
    if (bar && pointer?.paneId === this.hooks.pricePane) {
      const point = target.chart.convertFromPixel([{ y: pointer.y }], { paneId: pointer.paneId });
      price = (Array.isArray(point) ? point[0] : point)?.value;
    }
    this.hooks.post({ kind: 'crosshair', bar, symbol: target.symbol, price });
  }

  // --- The charts that follow ----------------------------------------------------

  /** Another chart moved or is pointed at. */
  take(link: ChartLink): void {
    if (link.kind === 'crosshair') {
      this.pointedAt = link.bar ? link : undefined;
      this.point(link);
      return;
    }
    this.view = { ...link, reveal: undefined };
    if (this.hooks.linked()) this.follow(link);
  }

  /** The chart was linked to the others, or taken off them. */
  sync(): void {
    const linked = this.hooks.linked();
    if (linked === this.wasLinked) return;
    this.wasLinked = linked;
    this.hooks.onNoBars(false);
    if (!linked) this.focusRight = undefined;
    else if (this.view) this.follow(this.view);
  }

  /** The chart's bars are in. `kept`: it shows the same bars as before, where the user left them. */
  loaded(kept: boolean): void {
    if (this.view && this.hooks.linked() && (this.behind || !kept)) this.follow(this.view);
  }

  private follow(link: ChartViewLink): void {
    const target = this.ready();
    const width = target && this.width(target);
    this.behind = !width;
    if (!target || !width) return;
    // What the user last did here is over: another chart leads now
    this.moved = false;
    this.quietly(() => this.goTo(target, width, link));
    // The crosshair stays at its pixel, where another bar is now
    if (this.pointedAt) this.point(this.pointedAt);
  }

  private goTo(target: LinkTarget, width: number, { at, focus, reveal, period, barSpace, gap }: ChartViewLink): void {
    const { chart, bars } = target;
    const { min, max } = this.hooks.barSpaceLimit;
    if (period === target.period) chart.setBarSpace(Math.min(max, Math.max(min, barSpace)));
    if (!focus) this.focusRight = undefined;
    const position = at ? this.scaleOf(target).positionOf(at) : bars.length;
    this.hooks.onNoBars(position < 0);
    const space = chart.getBarSpace().bar;
    if (focus && (reveal || this.focusRight === undefined)) {
      const x = width - (this.positionAt(target, width) - position) * space;
      if (position >= 0 && x >= 0 && x <= width) {
        // In sight already: no need to move it from under the user's eyes
        this.focusRight = width - x;
        return;
      }
      this.focusRight = width / 2;
    }
    const right = position + (this.focusRight ?? 0) / space;
    if (gap !== undefined && period === target.period) {
      this.scrollTo(target, width, bars.length + gap / space);
    } else if (position >= bars.length || right > bars.length - 1) {
      if (!this.newestInSight(target)) chart.scrollToRealTime(0);
    } else {
      // No empty half beside the oldest bars
      this.scrollTo(target, width, Math.max(right, Math.min(width / space, bars.length)));
    }
    if (!reveal) return;
    // Near the ends of the history the bar is not in the middle
    const fromRight = (this.positionAt(target, width) - position) * space;
    if (position >= 0 && fromRight >= 0 && fromRight <= width) this.focusRight = fromRight;
  }

  /** Bring a place to the right edge. */
  private scrollTo(target: LinkTarget, width: number, position: number): void {
    const distance = (this.positionAt(target, width) - position) * target.chart.getBarSpace().bar;
    if (Math.abs(distance) >= 1) target.chart.scrollByDistance(distance, 0);
  }

  private point({ bar, symbol, price }: CrosshairLink): void {
    const target = this.ready();
    if (!target) return;
    this.pointer = undefined;
    this.pointed = false;
    const index = bar ? this.scaleOf(target).barOf(bar) : undefined;
    this.hooks.onPointed(index);
    // Out of sight too: the legend tells the bar's values, and its date is at that edge of the chart
    const x = index === undefined ? NaN : this.xOf(target, index);
    if (!Number.isFinite(x)) {
      // The chart library takes a missing crosshair, its type does not
      target.chart.executeAction('onCrosshairChange', null as never);
      return;
    }
    let y = NO_LINE_Y;
    if (price !== undefined && symbol === target.symbol) {
      const point = target.chart.convertToPixel({ value: price }, { paneId: this.hooks.pricePane });
      y = (Array.isArray(point) ? point[0] : point)?.y ?? NO_LINE_Y;
    }
    target.chart.executeAction('onCrosshairChange', { x, y, paneId: this.hooks.pricePane });
  }

  // --- Places on the chart -------------------------------------------------------

  private ready(): LinkTarget | undefined {
    const target = this.hooks.target();
    return target?.ready && target.bars.length ? target : undefined;
  }

  private scaleOf({ bars, period, timezone }: LinkTarget): LinkScale {
    if (this.scale?.bars !== bars || this.scale.period !== period) {
      this.scale = { bars, period, scale: new LinkScale(bars, period, timezone) };
    }
    return this.scale.scale;
  }

  private width({ chart }: LinkTarget): number | undefined {
    return chart.getSize(this.hooks.pricePane, 'main')?.width;
  }

  private newestInSight({ chart, bars }: LinkTarget): boolean {
    return chart.getVisibleRange().to >= bars.length;
  }

  /** The pixel of a bar's middle. */
  private xOf({ chart }: LinkTarget, dataIndex: number): number {
    const point = chart.convertToPixel({ dataIndex }, { paneId: this.hooks.pricePane });
    return (Array.isArray(point) ? point[0] : point)?.x ?? NaN;
  }

  /** The place under a pixel, in bars (see `LinkScale`). */
  private positionAt(target: LinkTarget, x: number): number {
    const last = target.bars.length - 1;
    return last + 0.5 + (x - this.xOf(target, last)) / target.chart.getBarSpace().bar;
  }
}
