/**
 * Pure helpers of the chart page, exported for PyneIDE's tests. Not an API:
 * anything here may change with the page.
 */
export { ColorTrack } from './page/colorTrack';
export { DrawingStore, drawDrawings, makeXResolver } from './page/drawings';
export { axisTicks, calculateEquitySummary, equityPointAtX, formatAxis } from './page/equityCurve';
export * from './page/liveSeries';
export { drawAreas, drawFills, drawSteplines } from './page/plotStyles';
export { renderRobustness } from './page/robustnessView';
export { buildTradeMarkerIndex } from './page/tradeMarkers';
export { tradeAtTimestamp } from './page/tradeNavigation';
