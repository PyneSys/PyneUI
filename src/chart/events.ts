/**
 * The events one chart's run produces, in the order it produces them: the start,
 * the plot keys and metas, the closed bars, colors, drawings, trades and stats,
 * and, live, the ticks of the forming bar and the feed's state. A host turns its
 * runner's output into these (PyneIDE from the bridge's NDJSON, the web app from
 * the PyneAOT module's output files); `ChartStream` turns them into chart page
 * messages, and `ChartComposer` merges several scripts' events into one chart's.
 */
import type {
  BarRow,
  ColorDeltaRow,
  DrawingEventRecord,
  FeedStatusEvent,
  PlotMetaRecord,
  RobustnessEvent,
  StartEvent,
  TickEvent,
  TradeRecord,
} from './records';

/** A run that stopped on an error. A host may add its own fields (a code, a traceback). */
export interface ChartErrorEvent {
  e: 'error';
  message: string;
}

export type ChartEvent =
  | StartEvent
  | { e: 'bars'; d: BarRow[] }
  | { e: 'plotKeys'; keys: string[] }
  | { e: 'plotMeta'; metas: PlotMetaRecord[] }
  | { e: 'colors'; d: ColorDeltaRow[] }
  | { e: 'drawings'; d: DrawingEventRecord[] }
  | { e: 'trades'; d: TradeRecord[] }
  /** The full set of open trades; each set replaces the previous one. */
  | { e: 'openTrades'; d: TradeRecord[] }
  | { e: 'stats'; d: Record<string, number | null> }
  | RobustnessEvent
  | ChartErrorEvent
  | { e: 'end'; bars: number; cancelled: boolean }
  /** A live chart's history is complete; what follows is live. */
  | { e: 'live' }
  | TickEvent
  | FeedStatusEvent;

const CHART_EVENTS: ReadonlySet<string> = new Set<ChartEvent['e']>([
  'start', 'bars', 'plotKeys', 'plotMeta', 'colors', 'drawings', 'trades', 'openTrades', 'stats',
  'robustness', 'error', 'end', 'live', 'tick', 'feedStatus',
]);

/**
 * Whether a runner's event is one of a chart's, so a host whose runner also
 * reports other things (progress, logs) can pass on only these.
 * @param event - An event of the host's runner
 */
export function isChartEvent<E extends { e: string }>(event: E): event is Extract<E, ChartEvent> {
  return CHART_EVENTS.has(event.e);
}
