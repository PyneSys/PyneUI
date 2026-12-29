/**
 * The records a Pyne run streams to the chart: bars, plots, trades, drawings,
 * the strategy report. PyneIDE's bridge produces them; PyneUI's chart draws them.
 */
/**
 * The engine's running equity extremes after a bar:
 * [maxDrawdown, maxDrawdownPct, maxRunup, maxRunupPct], the values
 * `strategy.max_drawdown` / `strategy.max_runup` (and their percents) report.
 */
export type EquityExcursions = [number | null, number | null, number | null, number | null];

/**
 * One bar row: [timeMs, open, high, low, close, volume, plots, equity, excursions].
 * `plots` aligns to the most recent `plotKeys` event; rows may carry fewer
 * plot columns than the current key list (missing trailing values are null).
 * `equity` and `excursions` are only present for strategies.
 */
export type BarRow = [
  number,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  (number | null)[] | null,
  (number | null)?,
  (EquityExcursions | null)?,
];

export interface TradeRecord {
  entryId: string | null;
  entryBar: number;
  entryTime: number;
  entryPrice: number | null;
  entryComment: string | null;
  exitId: string | null;
  exitBar: number;
  exitTime: number;
  exitPrice: number | null;
  exitComment: string | null;
  size: number | null;
  commission: number | null;
  profit: number | null;
  profitPct: number | null;
  cumProfit: number | null;
  cumProfitPct: number | null;
  maxRunup?: number | null;
  maxRunupPct?: number | null;
  maxDrawdown?: number | null;
  maxDrawdownPct?: number | null;
  /** Legacy CSV signals combine comments and order IDs into one column. */
  entrySignal?: string | null;
  exitSignal?: string | null;
}

export interface StartEvent {
  e: 'start';
  script: string;
  /** Resolved Pyne workdir for chart links. */
  workdir?: string;
  scriptTitle?: string;
  scriptShortTitle?: string;
  scriptType: 'indicator' | 'strategy' | 'library';
  /** Script-level `overlay=` from indicator()/strategy(): plots default to the price pane. */
  overlay: boolean;
  /** Several scripts in one stream (a dashboard chart): the ones that draw on a
   * pane of their own, top to bottom. Their records name it in `pane`. */
  panes?: string[];
  /** Several scripts in one stream: the ones it holds. A script of the chart that
   * is not among them is still loading. */
  scripts?: string[];
  /** Strategy starting balance; absent for indicators and legacy persisted outputs. */
  initialCapital?: number;
  /** True for a data-only chart preview (raw candles, no script/plots). */
  dataOnly?: boolean;
  syminfo: Record<string, string | number | boolean | null>;
  data: string;
  range: { from: number; to: number; bars: number };
  /** A live chart: the provider string and whether the strategy traded on the history. */
  live?: { provider: string; historyTrades: boolean };
  outputs: {
    plot: string;
    strat: string | null;
    trades: string | null;
    /** Native PyneCore visualization sidecar (newline-delimited JSON). */
    viz?: string | null;
    /** Per-line profile (JSON), written when a profiled run completes. */
    profile?: string | null;
    /** Robustness test results (JSON), written after the last bar of a tested run. */
    robustness?: string | null;
  };
}

/** One percentile summary of a random distribution (p5..p95). */
export interface Percentiles {
  p5: number | null;
  p25: number | null;
  p50: number | null;
  p75: number | null;
  p95: number | null;
}

/** One Monte Carlo of a strategy's trade sequence: running totals or an account. */
export interface MonteCarloRecord {
  method: string;
  draws: number;
  seed: number;
  trades: number;
  compound: boolean;
  initial_capital: number | null;
  final: Percentiles;
  max_drawdown: Percentiles;
  share_losing: number | null;
  ruin_level: number | null;
  share_ruined: number | null;
  target_level: number | null;
  share_target: number | null;
  /** The p5..p95 fan after every `trade`-th trade. */
  bands: (Percentiles & { trade: number })[];
}

/** One coin-flip test: the real total against the random totals. */
export interface CoinFlipRecord {
  mode: 'direction' | 'timing';
  method: string;
  unit: string;
  draws: number;
  seed: number;
  real: number | null;
  trades: number;
  distribution: Percentiles;
  percentile: number | null;
  share_better: number | null;
  /** Real trades the paired direction test found no counterpart for. */
  unpaired?: number;
  /** False when too few trades paired for a verdict. */
  valid?: boolean;
  /** Backtests a test that runs one per draw would run without an early stop. */
  planned?: number;
  /** Why such a test stopped before `planned` backtests; null when it ran them all. */
  stop_reason?: string | null;
  description: string;
  verdict: string;
  notes: string[];
  /** Equal-width bins over the random totals and the real one. */
  histogram: { edges: (number | null)[]; counts: number[] };
  [key: string]: unknown;
}

/** One row of the robustness summary table (the `_robustness.csv` columns). */
export type RobustnessRow = Record<string, string | number | null>;

/** The statistics of one trade sample (the whole run, a cost level or a period). */
export type SampleSummary = Record<string, number | string | null>;

/**
 * The robustness report of one strategy run, as PyneCore's
 * `RobustnessReport.to_dict()` writes it, plus the summary `rows`, a histogram
 * per coin flip and the CSV `files` written next to it.
 */
export interface RobustnessReport {
  schema_version: number;
  unit: 'r' | 'currency' | 'percent';
  trades: number;
  skipped: number;
  summary: SampleSummary;
  hit_rate: Record<string, number | null>;
  bootstrap: Record<string, number | string | boolean | null>;
  monte_carlo: MonteCarloRecord;
  account: MonteCarloRecord | null;
  account_sizing: string | null;
  /** Trades the leverage limit made risk less, null without a limit. */
  account_capped?: number | null;
  costs: { unit: string; break_even_bps: number | null; rows: (SampleSummary & { bps: number })[] };
  periods: (SampleSummary & { period: string; label: string })[];
  coinflips: CoinFlipRecord[];
  rows: RobustnessRow[];
  files: string[];
  [key: string]: unknown;
}

/** The `robustness` event: the report, or why the run was not tested. */
export interface RobustnessEvent {
  e: 'robustness';
  /** False when the installed PyneCore has no robustness tests. */
  supported: boolean;
  report: RobustnessReport | null;
  message?: string;
  file?: string;
}

/**
 * Serialized pynecore PlotMeta (viz layer, pynecore >= 6.6): the static
 * style metadata of one plot-family output. Emitted lazily on the first bar
 * the plot fires; a repeated `id` is an UPDATE (a plot turning `dynamic`
 * re-emits its meta). Only the core fields are typed — kind-specific extras
 * pass through untyped.
 */
export interface PlotMetaRecord {
  id: string;
  kind:
    | 'plot'
    | 'shape'
    | 'char'
    | 'arrow'
    | 'candle'
    | 'bar'
    | 'bgcolor'
    | 'barcolor'
    | 'hline'
    | 'fill';
  title?: string;
  /** Static color as #RRGGBBAA (alpha last, FF = opaque). */
  color?: string;
  linewidth?: number;
  /** Style name, e.g. 'line' | 'histogram' | 'circles' (kind 'plot'). */
  style?: string;
  histbase?: number;
  trackprice?: boolean;
  offset?: number;
  show_last?: number;
  /** The chart locations the plot shows in ('pane', 'data_window',
   * 'price_scale', 'status_line', 'pine_screener'); pynecore < 6.12.1 wrote
   * one name instead, 'all' for every location. */
  display?: string[] | string;
  format?: string;
  precision?: number;
  force_overlay?: boolean;
  /** The own pane it belongs to, one of the start's `panes`. */
  pane?: string;
  /** Several scripts in one stream: the one it belongs to. Its id, title and
   * references start with it (`<script>: `). */
  script?: string;
  /** False: the script keeps the plot out of the Style tab. */
  editable?: boolean;
  /** Fixed price level (kind 'hline'). */
  price?: number;
  /** 'solid' | 'dotted' | 'dashed' (kind 'hline'). */
  linestyle?: string;
  /** Marker glyph (kind 'char'). */
  char?: string;
  /** 'abovebar' | 'belowbar' | 'top' | 'bottom' | 'absolute' (shape/char). */
  location?: string;
  /** 'auto' | 'tiny' | 'small' | 'normal' | 'large' | 'huge' (shape/char). */
  size?: string;
  /** Text drawn with the marker (shape/char). */
  text?: string;
  textcolor?: string;
  /** Up/down arrow colors (kind 'arrow'). */
  colorup?: string;
  colordown?: string;
  /** Arrow length bounds in pixels (kind 'arrow'). */
  minheight?: number;
  maxheight?: number;
  /** Wick/border colors (kind 'candle'). */
  wickcolor?: string;
  bordercolor?: string;
  /** Referenced plot titles or hline ids (kind 'fill'). */
  plot1?: string;
  plot2?: string;
  hline1?: string;
  hline2?: string;
  /** True: the fill continues across na gaps (kind 'fill'). */
  fillgaps?: boolean;
  /** True once per-bar colors flow on this plot's channel in `colors`. */
  dynamic?: boolean;
  [key: string]: unknown;
}

/**
 * One dynamic color channel value: #RRGGBBAA, null (off/na), or an array
 * for compound families (shape/char: [color, textcolor]; arrow: [up, down];
 * candle: [color, wick, border]; fill gradient: [topVal, bottomVal,
 * topColor, bottomColor]).
 */
export type ColorEnc = string | number | null | (string | number | null)[];

/**
 * Per-bar color deltas: [timeMs, {channelId: enc}]. Delta semantics — a
 * channel appears only when its value changed; carry the last value forward.
 * `timeMs` always refers to an already-delivered bar row.
 */
export type ColorDeltaRow = [number, Record<string, ColorEnc>];

/** Drawing object families of the pynecore viz journal. */
export type DrawingFamily = 'line' | 'label' | 'box' | 'table' | 'polyline' | 'linefill';

/**
 * One drawing journal event (pynecore viz layer, protocol v3): the live
 * drawing registries diffed per bar. `id` is the object's run-stable vid;
 * `s` is the full serialized state (absent for deletes) — colors are
 * #RRGGBBAA, enums are names (xloc 'bar_index'|'bar_time', extend
 * 'none'|'left'|'right'|'both', line style 'solid'|'dotted'|'dashed'|
 * 'arrow_*', ...), na coordinates are null; `pane` is the own pane it belongs to,
 * one of the start's `panes`. `i` is the 0-based bar index
 * the change was detected on and always refers to an already-delivered bar.
 */
export interface DrawingEventRecord {
  i: number;
  op: 'create' | 'update' | 'delete';
  obj: DrawingFamily;
  id: number;
  s?: Record<string, unknown>;
}

/**
 * The forming bar's latest live update, at most 10 per second. Provisional: the
 * next tick replaces all of it, the bar's close (a `bars` row with the same
 * timestamp) supersedes it. `ran` is false when the script did not run on the
 * update (a strategy without `calc_on_every_tick`): then only the candle is new.
 */
export interface TickEvent {
  e: 'tick';
  ran: boolean;
  d: BarRow;
  /** Every dynamic color channel of the run (a full set, not a delta). */
  colors?: Record<string, ColorEnc>;
  /** Drawing changes against the last closed bar. */
  drawings?: DrawingEventRecord[];
  /** Strategy: the trades the bar has closed so far. */
  trades?: TradeRecord[];
  /** Strategy: the trades open after this update (a full set). */
  openTrades?: TradeRecord[];
}

/** State of the live feed. */
export interface FeedStatusEvent {
  e: 'feedStatus';
  state: 'connecting' | 'live' | 'reconnecting' | 'market_closed' | 'stopped';
  /** Reconnect attempt within one outage, from 1; 0 otherwise. */
  attempt: number;
  /** Seconds since the outage began, on `reconnecting`. */
  offlineSeconds: number | null;
  error: string | null;
}
