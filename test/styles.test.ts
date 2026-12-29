import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlotMetaRecord } from '../src/chart/records.ts';
import { changedStyle, type StylePlot } from '../dist/chart/index.js';
import {
  ColorTrack, PLOT_COLORS, assignListColors, fillListColor, recolor, stylePlot, styledMeta,
} from '../dist/chart/internal.js';

const [BLUE, SECOND, THIRD] = PLOT_COLORS;
const plot = (id: string, over: Partial<PlotMetaRecord> = {}): PlotMetaRecord => ({ id, kind: 'plot', ...over });

function assign(metas: PlotMetaRecord[], assigned = new Map<string, string>()): Record<string, string> {
  assignListColors(metas, (meta) => (meta.display?.length === 0 ? undefined : meta.pane ?? 'price'), assigned);
  return Object.fromEntries(assigned);
}

test('the first plot without a color is blue, each further one takes the next of the list', () => {
  assert.deepEqual(assign([plot('a: MA', { script: 'a' })]), { 'a: MA': BLUE });
  assert.deepEqual(
    assign([plot('a: MA', { script: 'a' }), plot('b: MA', { script: 'b' }), plot('c: MA', { script: 'c' })]),
    { 'a: MA': BLUE, 'b: MA': SECOND, 'c: MA': THIRD }
  );
});

test('the list starts again after its last color', () => {
  const metas = Array.from({ length: PLOT_COLORS.length + 2 }, (_, i) => plot(`p${i}`));
  assert.deepEqual(Object.values(assign(metas)), [...PLOT_COLORS, BLUE, SECOND]);
});

test('each pane counts on its own, and only plots that take a color of the list', () => {
  const metas = [
    plot('hidden', { display: [] }),
    plot('signal', { color: '#FF6D00FF', pane: 'macd' }),
    plot('perbar', { dynamic: true }),
    { id: 'zero', kind: 'hline' } as PlotMetaRecord,
    plot('macd', { pane: 'macd' }),
    plot('ma'),
  ];
  assert.deepEqual(assign(metas), { macd: BLUE, ma: BLUE });
});

test('a color another plot on the pane names is passed over', () => {
  const ma = plot('x: MA', { script: 'x', color: '#FF6D00FF' });
  assert.deepEqual(assign([plot('a: A', { script: 'a' }), ma, plot('b: B', { script: 'b' })]), { 'a: A': BLUE, 'b: B': THIRD });
});

test('the default blue written out counts as no color', () => {
  const sma = (script: string) => plot(`${script}: MA`, { script, color: '#2962ffff' });
  assert.deepEqual(assign([sma('a')]), { 'a: MA': BLUE });
  assert.deepEqual(assign([sma('a'), sma('b'), plot('c: HMA', { script: 'c' })]), { 'a: MA': BLUE, 'b: MA': SECOND, 'c: HMA': THIRD });
  assert.equal(styledMeta(sma('b'), SECOND, undefined, undefined).color, SECOND);
  assert.deepEqual(stylePlot(sma('b'), SECOND, undefined)?.colors, [{ key: '#2962FFFF', label: 'Color', color: `${SECOND}FF` }]);
  // A transparent one is a choice
  assert.deepEqual(assign([plot('x', { color: '#2962FF80' })]), {});
});

test('the lines of a band that name the blue stay of one color', () => {
  const band = (script: string) => ['Upper', 'Basis', 'Lower'].map((id) => plot(`${script}: ${id}`, { script, color: '#2962FFFF' }));
  assert.deepEqual(Object.values(assign(band('a'))), [BLUE, BLUE, BLUE]);
  assert.deepEqual(Object.values(assign([...band('a'), ...band('b')])), [BLUE, BLUE, BLUE, SECOND, SECOND, SECOND]);
});

test('a plot keeps its color when another script leaves, and the freed one is given again', () => {
  const assigned = new Map<string, string>();
  const [a, b, c] = ['a', 'b', 'c'].map((script) => plot(`${script}: MA`, { script }));
  assign([a, b], assigned);
  assign([b], assigned);
  assert.equal(assigned.get('b: MA'), SECOND);
  assign([b, c], assigned);
  assert.equal(assigned.get('c: MA'), BLUE);
});

test('a fill that is blue or names no color follows its lines', () => {
  const fill = (script: string, over: Partial<PlotMetaRecord> = {}): PlotMetaRecord =>
    ({ id: `${script}: f`, kind: 'fill', script, plot1: `${script}: U`, plot2: `${script}: L`, ...over });
  const lines = ['a', 'b'].flatMap((script) => ['U', 'L'].map((id) => plot(`${script}: ${id}`, { script, color: '#2962FFFF' })));
  const metas = new Map(lines.map((meta) => [meta.id, meta]));
  const assigned = new Map<string, string>();
  assign(lines, assigned);
  const color = fillListColor(fill('b'), metas, assigned);
  assert.equal(color, SECOND);
  // The first band stays as the script has it
  assert.equal(fillListColor(fill('a'), metas, assigned), undefined);

  assert.equal(styledMeta(fill('b'), color, undefined, undefined).color, SECOND);
  assert.equal(styledMeta(fill('b', { color: '#2962FF0D' }), color, undefined, undefined).color, `${SECOND}0D`);
  assert.equal(styledMeta(fill('b', { color: '#4CAF500D' }), color, undefined, undefined).color, '#4CAF500D');
  // color.new(#2962FF, 95) comes per bar
  const perBar = fill('b', { dynamic: true });
  assert.equal(recolor(perBar, color)?.('#2962FF0D'), `${SECOND}0D`);
  // color.rgb(33, 150, 243, 95), the blue of the built-in bands
  assert.equal(recolor(perBar, color)?.('#2196F30D'), `${SECOND}0D`);
  assert.equal(recolor(perBar, color)?.('#4CAF500D'), '#4CAF500D');
  assert.equal(recolor(perBar, color, { '#2962FF0D': '#000000FF' })?.('#2962FF0D'), '#000000FF');
  assert.deepEqual(stylePlot(perBar, color, seen(['#2962FF0D']))?.colors, [{ key: '#2962FF0D', label: 'Color', color: `${SECOND}0D` }]);
  // Lines with a color of their own lead nothing
  const own = new Map([['b: U', plot('b: U', { color: '#4CAF50FF' })], ['b: L', plot('b: L', { color: '#4CAF50FF' })]]);
  assign([...own.values()], assigned);
  assert.equal(fillListColor(fill('b'), own, assigned), undefined);
});

test('a fixed blue that comes per bar takes a color of the list, computed colors do not', () => {
  const band = (script: string) => plot(`${script}: U`, { script, color: '#2962FFFF', dynamic: true });
  const metas = [band('a'), band('b'), plot('c: MA', { script: 'c' })];
  const colors = new Map([['a: U', seen(['#2962FFFF'])], ['b: U', seen(['#2962FFFF'])]]);
  const assigned = new Map<string, string>();
  const run = () => assignListColors(metas, () => 'price', assigned, (id) => colors.get(id));
  run();
  assert.deepEqual(Object.fromEntries(assigned), { 'a: U': BLUE, 'b: U': SECOND, 'c: MA': THIRD });
  assert.equal(recolor(metas[1], SECOND)?.('#2962FFFF'), SECOND);
  assert.equal(styledMeta(metas[1], SECOND, undefined, undefined).color, SECOND);
  assert.deepEqual(stylePlot(metas[1], SECOND, colors.get('b: U'))?.colors, [{ key: '#2962FFFF', label: 'Color', color: `${SECOND}FF` }]);

  // Blue on some bars and red on others is the script's own choice
  colors.set('b: U', seen(['#2962FFFF', '#F23645FF']));
  run();
  assert.equal(assigned.has('b: U'), false);
  colors.set('b: U', seen(Array.from({ length: 12 }, (_, i) => `#2962${(16 + i).toString(16)}FF`)));
  run();
  assert.equal(assigned.has('b: U'), false);
});

test('a track tells when a channel got a color it had not had', () => {
  const track = new ColorTrack();
  const bars = new Map([[1, 0], [2, 1], [3, 2]]);
  assert.equal(track.addRows([[1, { x: '#2962FFFF' }]], bars), true);
  assert.equal(track.addRows([[2, { x: null }], [3, { x: '#2962FFFF' }]], bars), false);
  assert.equal(track.addRows([[3, { x: '#F23645FF' }]], bars), true);
});

/** The colors a track saw on channel `x`. */
function seen(values: Parameters<ColorTrack['setProvisional']>[1][string][]) {
  const track = new ColorTrack();
  track.addRows(values.map((value, i) => [i, { x: value }]), new Map(values.map((_, i) => [i, i])));
  return track.seen('x');
}

test('a fixed color made with color.new() can be set, though it comes per bar', () => {
  const colors = stylePlot(plot('x', { dynamic: true }), undefined, seen(['#FFAABB80']))?.colors;
  assert.deepEqual(colors, [{ key: '#FFAABB80', label: 'Color', color: '#FFAABB80' }]);
  // PyneCore also records the first bar's color in the meta
  assert.deepEqual(stylePlot(plot('x', { dynamic: true, color: '#FFAABB80' }), undefined, seen(['#FFAABB80']))?.colors, colors);
});

test('a few alternating colors are listed one by one, computed ones are not', () => {
  const few = stylePlot(plot('x', { dynamic: true }), undefined, seen(['#00FF00FF', null, '#FF0000FF', '#00FF00FF']));
  assert.deepEqual(few?.colors.map((color) => [color.label, color.color]), [['Color 0', '#00FF00FF'], ['Color 1', '#FF0000FF']]);
  const many = Array.from({ length: 20 }, (_, i) => `#0000${(i + 16).toString(16)}FF`);
  const computed = stylePlot(plot('x', { dynamic: true }), undefined, seen(many));
  assert.deepEqual([computed?.colors, computed?.computed], [[], true]);
});

test('the Style tab offers what the plot has, under its own id', () => {
  const own = stylePlot(plot('s1: MA', { script: 's1', title: 's1: MA' }), SECOND, undefined);
  assert.deepEqual(own, {
    id: 'MA', title: 'MA', kind: 'plot', visible: true, linewidth: 1, style: 'line', trackprice: false,
    colors: [{ key: 'default', label: 'Color', color: `${SECOND}FF` }],
  });
  assert.equal(stylePlot(plot('x', { editable: false }), BLUE, undefined), undefined);
  const gradient = stylePlot({ id: 'x', kind: 'fill', dynamic: true }, undefined, seen([[1, 0, '#00FF0080', '#FF000080']]));
  assert.deepEqual(gradient?.colors.map((color) => color.key), ['top:#00FF0080', 'bottom:#FF000080']);
});

test('the user\'s style replaces the script\'s', () => {
  const named = plot('x', { color: '#FF0000FF', display: ['pane', 'status_line'] });
  const drawn = styledMeta(named, undefined, { precision: 1, statusLine: false },
    { colors: { '#FF0000FF': '#00FF0080' }, linewidth: 3, style: 'area' });
  assert.deepEqual([drawn.color, drawn.linewidth, drawn.style, drawn.precision, drawn.display],
    ['#00FF0080', 3, 'area', 1, ['pane']]);
  assert.equal(styledMeta(plot('x'), SECOND, undefined, undefined).color, SECOND);
  assert.equal(styledMeta(plot('x'), SECOND, undefined, { colors: { default: '#000000FF' } }).color, '#000000FF');
  // An input chose another color since: the input wins
  assert.equal(styledMeta(plot('x', { color: '#0000FFFF' }), undefined, undefined, { colors: { '#FF0000FF': '#00FF00FF' } }).color, '#0000FFFF');
});

test('a plot the script keeps off the chart can be shown', () => {
  const off = plot('x', { display: ['data_window'] });
  const own = stylePlot(off, undefined, undefined);
  assert.equal(own?.visible, false);
  assert.deepEqual(changedStyle([own as StylePlot], { plots: { x: { visible: true } } }), { plots: { x: { visible: true } } });
  assert.deepEqual(changedStyle([own as StylePlot], { plots: { x: { visible: false } } }), {});
  assert.equal(styledMeta(off, undefined, undefined, { visible: true }).display, undefined);
});

test('per-bar colors are replaced value by value', () => {
  const track = new ColorTrack();
  track.addRows([[0, { x: '#FFAABB80' }], [1, { x: '#112233FF' }], [2, { x: null }]], new Map([[0, 0], [1, 1], [2, 2]]));
  const change = recolor(plot('x', { dynamic: true }), undefined, { '#FFAABB80': '#00FF0080' });
  assert.ok(change);
  track.setRecolors(new Map([['x', change]]));
  assert.deepEqual([0, 1, 2].map((bar) => track.colorAt('x', bar)), ['#00FF0080', '#112233FF', null]);
  assert.deepEqual(recolor({ id: 'x', kind: 'shape' }, undefined, { 'text:#FFFFFFFF': '#000000FF' })?.(['#FFFFFFFF', '#FFFFFFFF']), ['#FFFFFFFF', '#000000FF']);
  assert.equal(recolor(plot('x'), undefined, {}), undefined);
});

test('only what differs from the script\'s own is saved', () => {
  const plots: StylePlot[] = [{
    id: 'MA', title: 'MA', kind: 'plot', visible: true, linewidth: 1, style: 'line',
    colors: [{ key: 'default', label: 'Color', color: '#2962FFFF' }],
  }];
  assert.deepEqual(changedStyle(plots, {
    statusLine: true,
    plots: { MA: { visible: true, linewidth: 1, style: 'line', colors: { default: '#2962ffff' } } },
  }), {});
  const kept = { precision: 0, plots: { Gone: { linewidth: 2 }, MA: { colors: { '#ABCDEFFF': '#000000FF' }, visible: false } } };
  assert.deepEqual(changedStyle(plots, kept), kept);
});
