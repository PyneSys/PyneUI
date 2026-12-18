/**
 * The live dashboard: its layout model and limits, the dashboard page, and the
 * composer that merges a chart's candles and several scripts into one chart's
 * event stream (see `ChartEvent` and `ChartStream` in the chart module).
 */
export * from './layout';
export * from './messages';
export { ChartComposer, SLOT_WAIT_MS, TICK_COALESCE_MS, type ComposerSlot, type ComposerCallbacks } from './composer';
export { mountDashboard, type CellPort, type DashboardOptions, type DashboardHandle } from './page';
export { installDashboardStyle } from './style';
