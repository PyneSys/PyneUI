/**
 * Message protocol between the chart page and its host: PyneIDE's chart panel
 * or dashboard, or a web app. A thin projection of the run's records: the host
 * forwards, the page owns all chart state.
 */
import type {
  BarRow,
  ColorDeltaRow,
  DrawingEventRecord,
  FeedStatusEvent,
  PlotMetaRecord,
  RobustnessReport,
  StartEvent,
  TickEvent,
  TradeRecord,
} from './records';
import type { CandleStyleId } from './candleStyle';
import type { ColorSchemeId } from './colorScheme';
import type { DrawingRecord } from './drawingRecord';
import type { PriceScaleId } from './priceScale';
import type { ScriptStyle, StylePlot } from './scriptStyle';

/** The version of this message contract, sent in `ready`. Raise it on any change. */
export const CHART_PROTOCOL = 5;

/** One visual chart marker aggregated from every native source breakpoint on
 * this script that contains the same managed time condition. */
export interface ChartBreakpointTarget {
  timestamp: number;
  enabled: boolean;
  count: number;
}

export interface ChartDebugPosition {
  barIndex: number;
  timestamp: number;
}

/** A script of a dashboard chart, as its Layers group shows it. */
export interface ChartCellScript {
  /** The script entry's id: the prefix of its plot ids (`ema_fast: `). */
  id: string;
  /** The script's title and the inputs the dashboard sets (`EMA · length 20`). */
  label: string;
  state: 'loading' | 'running' | 'error';
  /** Why it stopped. */
  message?: string;
}

/** What a chart in a dashboard cell shows beyond a chart tab: its scripts and
 * the cell's actions. */
export interface ChartCell {
  /** The chart's runners: `starting` and `loading` show `message` (the
   * download's progress) in the live indicator. */
  state: 'starting' | 'loading' | 'live' | 'reconnecting' | 'error' | 'stopped';
  message?: string;
  scripts: ChartCellScript[];
  /** Why no script can join the chart, when none can. */
  addScriptBlocked?: string;
  /** Why no chart can join the dashboard, when none can. */
  addChartBlocked?: string;
  /** The dashboard holds another chart: the cell's grip can move this one. */
  movable: boolean;
  /** The host can open a chart in a further window of the dashboard. */
  windows?: boolean;
  /** The user's drawings the dashboard file keeps for the chart. The chart
   * takes them when it first sees `symbol` and owns them from then on, saving
   * every change back with a `drawings` action. */
  drawings: { symbol: string; timeframe: string; records: DrawingRecord[] };
}

/** A dashboard cell's action, asked from its chart's toolbar or Layers menu. */
export type ChartCellAction =
  | { kind: 'addScript' }
  | { kind: 'editScript'; id: string }
  | { kind: 'removeScript'; id: string }
  | { kind: 'addChart'; direction: 'horizontal' | 'vertical' }
  /** Add a chart in a new window of the dashboard, which can go to another screen. */
  | { kind: 'addChartWindow' }
  /** Fill the whole dashboard with this chart, or put it back in its cell. */
  | { kind: 'toggleMaximize' }
  | { kind: 'removeChart' }
  /** The cell is dragged by its grip or its toolbar's empty middle: the
   * pointer in the frame's own coordinates.
   * The dashboard page follows the drag; the extension never hears of it. */
  | { kind: 'move'; phase: 'start' | 'move' | 'end' | 'cancel'; x: number; y: number }
  | { kind: 'restart' }
  /** The chart's drawings changed: the full set for the dashboard file. */
  | { kind: 'drawings'; symbol: string; records: DrawingRecord[] };

export type ChartInMessage =
  | { type: 'reset'; start: StartEvent }
  /** The chart's run is starting or loads its history: a chart of its own shows a
   * spinner until the host says it is over (a dashboard cell has its `state`). */
  | { type: 'loading'; loading: boolean }
  /** A dashboard cell's scripts and actions; each one replaces the last. */
  | { type: 'cell'; cell: ChartCell }
  /** The dashboard chart fills the whole dashboard (or is back in its cell). */
  | { type: 'maximized'; maximized: boolean }
  /** Rows in time order; a row with the last row's timestamp replaces it. */
  | { type: 'bars'; rows: BarRow[] }
  /** A live chart's history is complete: from here on the chart takes single
   * bar updates and reloads its data only when it drops its oldest bars. */
  | { type: 'live' }
  /** A live chart dropped its oldest bars: `base` is the bar index of its first
   * bar now. Drop the bars before it (on a replay it comes before the bars). */
  | { type: 'barBase'; base: number }
  /** The forming bar's latest update; the next tick or the bar's close
   * replaces it. */
  | { type: 'tick'; tick: TickEvent }
  | { type: 'feedStatus'; status: FeedStatusEvent }
  | { type: 'plotKeys'; keys: string[] }
  | { type: 'plotMeta'; metas: PlotMetaRecord[] }
  | { type: 'colors'; d: ColorDeltaRow[] }
  | { type: 'drawings'; d: DrawingEventRecord[] }
  | { type: 'trades'; trades: TradeRecord[] }
  /** The full set of open trades; each set replaces the previous one. */
  | { type: 'openTrades'; trades: TradeRecord[] }
  | { type: 'stats'; stats: Record<string, number | null> }
  /** Robustness tests of the run, sent after its last bar (before `end`). */
  | { type: 'robustness'; report: RobustnessReport }
  | { type: 'debugPosition'; position?: ChartDebugPosition }
  | { type: 'breakpoints'; targets: ChartBreakpointTarget[] }
  | { type: 'breakpointSelection'; label?: string }
  /** Persisted candle style pushed from the host: on webview load and on every
   * settings change, so every open chart follows the one setting. */
  | { type: 'candleStyle'; style: CandleStyleId }
  /** Persisted price-scale mode, pushed on the same occasions as candleStyle. */
  | { type: 'priceScale'; scale: PriceScaleId }
  /** Persisted direction-color scheme, pushed on the same occasions. */
  | { type: 'colorScheme'; scheme: ColorSchemeId }
  /** The user's styles by script: a dashboard cell's script id, or '' for the
   * script of a chart of its own. The full set; it replaces the last one, and
   * the chart keeps it over a `reset`. */
  | { type: 'styles'; styles: Record<string, ScriptStyle> }
  /** Draw what was sent so far now, in a hidden tab too, and answer with `drawn`:
   * the host is about to take a picture of the page. */
  | { type: 'draw'; request: number }
  | { type: 'end'; bars: number; cancelled: boolean };

export type ChartOutMessage =
  | { type: 'ready'; protocol: number }
  /** The chart shows everything sent before the `draw` with this number. */
  | { type: 'drawn'; request: number }
  | { type: 'openCsv'; which: 'plot' | 'trades' }
  | { type: 'editProperties' }
  /** A plot was double-clicked: open its script's settings. A dashboard cell
   * asks with its `editScript` action instead, which names the script. */
  | { type: 'editScript' }
  /** Toolbar pick: the host owns persistence, the webview only asks. */
  | { type: 'setCandleStyle'; style: CandleStyleId }
  | { type: 'setPriceScale'; scale: PriceScaleId }
  | { type: 'setColorScheme'; scheme: ColorSchemeId }
  | { type: 'selectData' }
  /** A live chart's toolbar timeframe pick; without `timeframe` the host asks
   * for a custom one. */
  | { type: 'selectTimeframe'; timeframe?: string }
  | { type: 'selectBreakpointBar'; timestamp: number }
  | { type: 'removeBreakpointBar'; timestamp: number }
  | { type: 'cancelBreakpointSelection' }
  | { type: 'openLabelLink'; target: string }
  /** Data Window row click: the host owns the clipboard. */
  | { type: 'copyText'; text: string }
  /** What the settings form's Style tab can offer, by script as in `styles`:
   * sent when the history is in, and again when it changes. */
  | { type: 'styleTargets'; targets: Record<string, StylePlot[]> }
  /** A dashboard cell's action (embedded charts only). */
  | { type: 'cell'; action: ChartCellAction };
