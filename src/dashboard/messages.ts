/**
 * Message protocol between a dashboard page and its host. The page draws the
 * layout; each chart runs in an iframe of the chart page, whose messages travel
 * through the dashboard page (`chart` in, `frame` out) as a lone chart's would.
 * The chart's toolbar and Layers menu carry the cell's own controls (`cell`
 * messages of the chart protocol).
 */
import type { ChartCell, ChartInMessage, ChartLink, ChartOutMessage } from '../chart/messages';
import type { DropSide, LayoutNode } from './layout';

/** The version of this contract, posted with `ready`. */
export const DASHBOARD_PROTOCOL = 3;

export type DashboardChartState = ChartCell['state'];

export interface DashboardViewChart {
  state: DashboardChartState;
  /** An error, or the history download's progress. */
  message?: string;
  /**
   * How much of the chart's history has downloaded, 0 to 1, while it does:
   * the chart is covered with `message`, a progress bar and `detail`.
   */
  progress?: number;
  /** A line under the progress bar, such as where the history comes from. */
  detail?: string;
  /** The chart has no bars yet: while it starts and loads without a `progress`,
   * it is covered with a spinner and `message`. */
  empty?: boolean;
}

export interface DashboardView {
  name: string;
  layout: LayoutNode | undefined;
  /** Each chart's runner state; the iframe shows the rest (see `ChartCell`). */
  charts: Record<string, DashboardViewChart>;
  /** Further windows show other charts of the dashboard: the page posts what its
   * charts tell each other (`link`), for the host to pass on to those windows. */
  windows?: boolean;
  /** The dashboard cannot be shown: why. */
  error?: string;
}

export type DashboardInMessage =
  | { type: 'view'; view: DashboardView }
  | { type: 'chart'; key: string; message: ChartInMessage }
  /** A chart in another window of the dashboard moved or is pointed at. */
  | { type: 'link'; link: ChartLink };

export type DashboardOutMessage =
  | { type: 'ready'; protocol: number }
  | { type: 'frame'; key: string; message: ChartOutMessage }
  /** A chart moved or is pointed at (only with the view's `windows`). */
  | { type: 'link'; link: ChartLink }
  /** The empty dashboard's "Add chart". */
  | { type: 'addChart' }
  | { type: 'resize'; path: number[]; sizes: number[] }
  /** A chart dragged onto `side` of `target`'s cell; no target:
   * onto that edge of the whole dashboard. */
  | { type: 'moveChart'; key: string; target: string | undefined; side: DropSide }
  /** A stopped chart's "Retry". */
  | { type: 'restartChart'; key: string }
  /** The button under the error of a dashboard that cannot be shown. */
  | { type: 'errorAction' };
