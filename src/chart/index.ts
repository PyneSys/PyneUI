/**
 * The chart's host side: the message contract, the run records, the page
 * template and the display settings. Free of DOM and `klinecharts`, so a VS Code
 * extension host can import it. The page itself is `chart/chart.js`.
 */
export * from './barRows';
export * from './candleStyle';
export * from './chartHtml';
export * from './colorScheme';
export * from './drawingRecord';
export * from './labelLinks';
export * from './liveWindow';
export * from './messages';
export * from './priceScale';
export type * from './records';
