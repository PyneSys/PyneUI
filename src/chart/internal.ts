/**
 * Pure helpers of the chart page, exported for PyneIDE's tests. Not an API:
 * anything here may change with the page.
 */
export { ColorTrack } from './page/colorTrack';
export { DrawingStore, drawDrawings, makeXResolver } from './page/drawings';
export { axisTicks, calculateEquitySummary, equityPointAtX, formatAxis } from './page/equityCurve';
export * from './page/liveSeries';
export { buildHlineFigure, drawAreas, drawFills, drawSteplines, plotColor } from './page/plotStyles';
export { renderRobustness } from './page/robustnessView';
export { PLOT_COLORS, assignListColors, fillListColor, recolor, styledMeta, stylePlot } from './page/styles';
export { buildTradeMarkerIndex } from './page/tradeMarkers';
export { tradeAtTimestamp } from './page/tradeNavigation';
