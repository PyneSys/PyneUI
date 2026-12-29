/**
 * The look of a script's plots beyond what its records say: the color of a plot
 * that names none, and the user's style (`ScriptStyle`). Both are applied to the
 * metas, so everything that draws or lists a plot reads one result.
 */
import type { ColorEnc, PlotMetaRecord } from '../records';
import type { PlotStyle, ScriptStyle, StyleColor, StylePlot } from '../scriptStyle';
import { displayIn, withoutStatusLine } from './panes';

/** The colors plots without one take in turn; the first is Pine's default. */
export const PLOT_COLORS = [
  '#2962FF',
  '#FF6D00',
  '#D500F9',
  '#00BFA5',
  '#FFD600',
  '#F50057',
  '#00B8D4',
  '#76FF03',
];
/** TradingView's color of an hline whose call names none. */
export const HLINE_DEFAULT = '#808080';
/** TradingView's color of a fill whose call names none. */
export const FILL_DEFAULT = '#2196F3';
export const ARROW_UP_DEFAULT = '#4CAF50';
export const ARROW_DOWN_DEFAULT = '#F23645';

/** What a color of a plot paints. The first one's key is the bare color. */
type ColorRole = 'color' | 'text' | 'up' | 'down' | 'wick' | 'border' | 'top' | 'bottom';

const ROLE_LABELS: Record<ColorRole, string> = {
  color: 'Color',
  text: 'Text',
  up: 'Up',
  down: 'Down',
  wick: 'Wick',
  border: 'Border',
  top: 'Top',
  bottom: 'Bottom',
};

/** The key of a color the script does not name. */
const UNNAMED = 'default';

/** The meta field that holds a role's static color. */
const ROLE_FIELDS: Partial<Record<ColorRole, 'color' | 'textcolor' | 'colorup' | 'colordown' | 'wickcolor' | 'bordercolor'>> = {
  color: 'color',
  text: 'textcolor',
  up: 'colorup',
  down: 'colordown',
  wick: 'wickcolor',
  border: 'bordercolor',
};

function rolesOf(kind: PlotMetaRecord['kind']): ColorRole[] {
  if (kind === 'shape' || kind === 'char') return ['color', 'text'];
  if (kind === 'arrow') return ['up', 'down'];
  if (kind === 'candle') return ['color', 'wick', 'border'];
  return ['color'];
}

/** What the element `index` of a per-bar color value paints; undefined for one that is no color. */
function roleAt(kind: PlotMetaRecord['kind'], index: number): ColorRole | undefined {
  if (kind === 'fill') return index === 0 ? 'color' : index === 2 ? 'top' : index === 3 ? 'bottom' : undefined;
  return rolesOf(kind)[index];
}

/** The color drawn for a role the script names no color for. */
function unnamedColor(meta: PlotMetaRecord, role: ColorRole): string | undefined {
  if (role === 'up') return ARROW_UP_DEFAULT;
  if (role === 'down') return ARROW_DOWN_DEFAULT;
  if (role !== 'color' || meta.dynamic) return undefined;
  if (meta.kind === 'plot') return PLOT_COLORS[0];
  if (meta.kind === 'hline') return HLINE_DEFAULT;
  if (meta.kind === 'fill') return FILL_DEFAULT;
  return undefined;
}

/** `#RRGGBBAA`, upper case. */
function full(color: string): string {
  return (color.length === 7 ? `${color}FF` : color).toUpperCase();
}

function colorKey(role: ColorRole, color: string): string {
  return role === 'color' ? color : `${role}:${color}`;
}

/** The default blue; a script that names it itself has made no choice. */
function isDefault(color: string | undefined): boolean {
  return color !== undefined && full(color) === full(PLOT_COLORS[0]);
}

/** Whether a plot takes a color of the list: a line plot that names none, or
 * the default blue. One whose colors come per bar (a compiler sends a fixed
 * color that way too) takes it while the blue is all that came. */
function takesListColor(meta: PlotMetaRecord, seen: SeenColors | undefined): boolean {
  if (meta.kind !== 'plot') return false;
  if (!meta.dynamic) return meta.color === undefined || isDefault(meta.color);
  if (!isDefault(meta.color)) return false;
  return !seen?.has(0) || (seen.get(0)?.every(isDefault) ?? false);
}

/**
 * Give every plot without a color of its own one of the list: the first on its
 * pane gets the default blue, each further one the next color. The plots of one
 * script that name the blue themselves (the lines of a band) take one color
 * together. A color another plot on the pane names is passed over while the
 * list has a free one.
 * @param metas The metas as the scripts sent them, in their order
 * @param paneOf The pane a plot shows on; undefined = nowhere, it takes no color
 * @param assigned The colors by plot id: a plot keeps the one it has
 * @param seenOf The colors that arrived per bar on a plot
 */
export function assignListColors(
  metas: Iterable<PlotMetaRecord>,
  paneOf: (meta: PlotMetaRecord) => string | undefined,
  assigned: Map<string, string>,
  seenOf: (id: string) => SeenColors | undefined = () => undefined
): void {
  const byPane = new Map<string, PlotMetaRecord[]>();
  for (const meta of metas) {
    const pane = meta.kind === 'plot' ? paneOf(meta) : undefined;
    if (pane === undefined) continue;
    const plots = byPane.get(pane);
    if (plots) plots.push(meta);
    else byPane.set(pane, [meta]);
  }
  for (const plots of byPane.values()) {
    // The plots that take one color together
    const groups: PlotMetaRecord[][] = [];
    const blues = new Map<string | undefined, PlotMetaRecord[]>();
    for (const meta of plots) {
      if (!takesListColor(meta, seenOf(meta.id))) {
        assigned.delete(meta.id);
        continue;
      }
      const together = isDefault(meta.color) ? blues.get(meta.script) : undefined;
      if (together) {
        together.push(meta);
        continue;
      }
      const group = [meta];
      groups.push(group);
      if (isDefault(meta.color)) blues.set(meta.script, group);
    }
    // How many times each color of the list is taken on the pane
    const taken = new Map<string, number>();
    const give = (group: PlotMetaRecord[], color: string): void => {
      for (const meta of group) assigned.set(meta.id, color);
      taken.set(color, (taken.get(color) ?? 0) + 1);
    };
    const waiting: PlotMetaRecord[][] = [];
    for (const group of groups) {
      const color = group.map((meta) => assigned.get(meta.id)).find((kept) => kept !== undefined);
      if (color === undefined) waiting.push(group);
      else give(group, color);
    }
    const named = new Set(
      plots.filter((meta) => meta.color !== undefined && !takesListColor(meta, seenOf(meta.id)))
        .map((meta) => full(meta.color as string).slice(0, 7))
    );
    for (const group of waiting) {
      const uses = (color: string): number => (taken.get(color) ?? 0) + (named.has(color) ? 1 : 0);
      const least = Math.min(...PLOT_COLORS.map(uses));
      give(group, PLOT_COLORS.find((color) => uses(color) === least) ?? PLOT_COLORS[0]);
    }
  }
}

/**
 * The color of the list a fill follows: the one the lines it lies between took,
 * so a second band's background goes with its lines. Undefined while they are
 * blue: the fill's own color is right then.
 */
export function fillListColor(
  fill: PlotMetaRecord,
  metas: ReadonlyMap<string, PlotMetaRecord>,
  assigned: ReadonlyMap<string, string>
): string | undefined {
  for (const ref of [fill.plot1, fill.plot2]) {
    const line = ref === undefined ? undefined : metas.get(ref);
    const color = line && assigned.get(line.id);
    if (color !== undefined) return color === PLOT_COLORS[0] ? undefined : color;
  }
  return undefined;
}

/** A named color of a plot as it is drawn before the user's style: a line's
 * default blue gives way to its color of the list, and a fill's blue (a line's
 * or a fill's default) does with its own opacity. */
function drawnColor(meta: PlotMetaRecord, color: string, listColor: string | undefined): string {
  if (listColor === undefined) return color;
  if (meta.kind === 'plot') return isDefault(color) ? listColor : color;
  if (meta.kind !== 'fill' || ![PLOT_COLORS[0], FILL_DEFAULT].includes(full(color).slice(0, 7))) return color;
  return listColor + full(color).slice(7);
}

/** The colors that arrived on a plot's channel: by element, in order of
 * appearance; undefined for an element with too many to list. */
export type SeenColors = ReadonlyMap<number, string[] | undefined>;

/** What the Style tab can offer of a plot; undefined for one the script keeps
 * out of it (`editable=false`).
 * @param meta The meta as the script sent it
 * @param listColor The plot's color of the list, if it took one; a fill's from `fillListColor`
 * @param seen Its per-bar colors
 */
export function stylePlot(
  meta: PlotMetaRecord,
  listColor: string | undefined,
  seen: SeenColors | undefined
): StylePlot | undefined {
  if (meta.editable === false) return undefined;
  const prefix = meta.script === undefined ? '' : `${meta.script}: `;
  const bare = (text: string): string => (text.startsWith(prefix) ? text.slice(prefix.length) : text);
  const colors: StyleColor[] = [];
  let computed = false;
  const byRole = new Map<ColorRole, StyleColor[]>();
  const add = (role: ColorRole, key: string, color: string): void => {
    const list = byRole.get(role) ?? [];
    byRole.set(role, list);
    if (!list.some((entry) => entry.key === key)) list.push({ key, label: '', color });
  };
  for (const role of rolesOf(meta.kind)) {
    const field = ROLE_FIELDS[role];
    const own = field && meta[field];
    const unnamed = role === 'color' && listColor !== undefined ? listColor : unnamedColor(meta, role);
    if (typeof own === 'string') add(role, colorKey(role, full(own)), full(drawnColor(meta, own, listColor)));
    else if (unnamed !== undefined && !meta.dynamic) add(role, colorKey(role, UNNAMED), full(unnamed));
  }
  for (const [index, list] of seen ?? []) {
    const role = roleAt(meta.kind, index);
    if (!role) continue;
    if (list) for (const color of list) add(role, colorKey(role, full(color)), full(drawnColor(meta, color, listColor)));
    else {
      computed = true;
      byRole.delete(role);
    }
  }
  for (const [role, list] of byRole) {
    list.forEach((entry, i) => {
      entry.label = list.length > 1 ? `${ROLE_LABELS[role]} ${i}` : ROLE_LABELS[role];
      colors.push(entry);
    });
  }
  const out: StylePlot = { id: bare(meta.id), title: bare(meta.title ?? meta.id), kind: meta.kind,
    visible: displayIn(meta.display, 'pane'), colors };
  if (computed) out.computed = true;
  if (meta.kind === 'plot') {
    out.linewidth = meta.linewidth ?? 1;
    out.style = meta.style ?? 'line';
    out.trackprice = meta.trackprice === true;
  } else if (meta.kind === 'hline') {
    out.linewidth = meta.linewidth ?? 1;
    out.linestyle = meta.linestyle ?? 'solid';
    if (typeof meta.price === 'number') out.price = meta.price;
  } else if (meta.kind === 'shape' || meta.kind === 'char') {
    if (meta.kind === 'shape') out.style = meta.style ?? 'xcross';
    out.location = meta.location ?? 'abovebar';
  }
  return out;
}

/** The meta the chart draws from: with the plot's color of the list and the user's style. */
export function styledMeta(
  meta: PlotMetaRecord,
  listColor: string | undefined,
  script: ScriptStyle | undefined,
  style: PlotStyle | undefined
): PlotMetaRecord {
  const out: PlotMetaRecord = { ...meta };
  if (meta.color !== undefined) out.color = drawnColor(meta, meta.color, listColor);
  else if (listColor !== undefined && !meta.dynamic) out.color = listColor;
  if (script?.precision !== undefined) out.precision = script.precision;
  if (style?.visible && !displayIn(meta.display, 'pane')) delete out.display;
  if (script?.statusLine === false) out.display = withoutStatusLine(out.display);
  if (!style) return out;
  for (const role of rolesOf(meta.kind)) {
    const field = ROLE_FIELDS[role];
    if (!field) continue;
    const own = meta[field];
    const color = style.colors?.[colorKey(role, typeof own === 'string' ? full(own) : UNNAMED)];
    if (color !== undefined) out[field] = color;
  }
  if (style.linewidth !== undefined) out.linewidth = style.linewidth;
  if (style.style !== undefined) out.style = style.style;
  if (style.trackprice !== undefined) out.trackprice = style.trackprice;
  if (style.linestyle !== undefined) out.linestyle = style.linestyle;
  if (style.price !== undefined) out.price = style.price;
  if (style.location !== undefined) out.location = style.location;
  return out;
}

/** The replacement of a plot's per-bar colors, or undefined when none is replaced. */
export function recolor(
  meta: PlotMetaRecord,
  listColor: string | undefined,
  colors: Record<string, string> = {}
): ((enc: ColorEnc) => ColorEnc) | undefined {
  if (listColor === undefined && Object.keys(colors).length === 0) return undefined;
  const one = (value: string | number | null, index: number): string | number | null => {
    const role = roleAt(meta.kind, index);
    if (typeof value !== 'string' || !role) return value;
    return colors[colorKey(role, full(value))] ?? drawnColor(meta, value, listColor);
  };
  return (enc) => (Array.isArray(enc) ? enc.map(one) : one(enc, 0));
}
