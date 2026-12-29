/**
 * The chart's host side: the message contract, the run records and the event
 * stream that becomes page messages, the page template and the display settings. Free of DOM and `klinecharts`, so a VS Code
 * extension host can import it. The page itself is `chart/chart.js`.
 */
export * from './barRows';
export * from './candleStyle';
export * from './chartHtml';
export * from './colorRows';
export * from './colorScheme';
export * from './drawingRecord';
export * from './events';
export * from './labelLinks';
export * from './messages';
export * from './priceScale';
export * from './scriptStyle';
export { ChartStream, emptySnapshot, type ChartSnapshot } from './stream';
export type * from './records';
