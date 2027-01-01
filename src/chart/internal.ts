/**
 * Pure helpers of the chart page, exported for PyneIDE's tests. Not an API:
 * anything here may change with the page.
 */
export { markedBars, markFigures, type MarkPlace } from './page/chartMark';
export { ColorTrack } from './page/colorTrack';
export { DrawingStore, drawDrawings, makeXResolver } from './page/drawings';
export { axisTicks, calculateEquitySummary, equityPointAtX, formatAxis } from './page/equityCurve';
export { LinkScale, periodLength } from './page/linkTime';
export * from './page/liveSeries';
export { plotAt } from './page/plotHits';
export { buildHlineFigure, drawAreas, drawFills, drawMarkers, drawSteplines, plotColor } from './page/plotStyles';
export { renderRobustness } from './page/robustnessView';
export { PLOT_COLORS, assignListColors, fillListColor, recolor, styledMeta, stylePlot } from './page/styles';
export { buildTradeMarkerIndex } from './page/tradeMarkers';
export { tradeAtTimestamp } from './page/tradeNavigation';
