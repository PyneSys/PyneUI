/**
 * The Style tab of the settings form: how a script's plots look. It lists what
 * the chart reported (`StylePlot`) and edits a `ScriptStyle`.
 */
import {
  changedStyle,
  fullColor,
  type PlotStyle,
  type ScriptStyle,
  type StyleColor,
  type StylePlot,
} from '../chart/scriptStyle';

type Choice = readonly [value: string, label: string];

const LINE_STYLES: Choice[] = [
  ['line', 'Line'],
  ['linebr', 'Line with breaks'],
  ['stepline', 'Step line'],
  ['steplinebr', 'Step line with breaks'],
  ['histogram', 'Histogram'],
  ['columns', 'Columns'],
  ['area', 'Area'],
  ['areabr', 'Area with breaks'],
  ['circles', 'Circles'],
  ['cross', 'Cross'],
];

const SHAPES: Choice[] = [
  ['xcross', 'X cross'],
  ['cross', 'Cross'],
  ['circle', 'Circle'],
  ['triangleup', 'Triangle up'],
  ['triangledown', 'Triangle down'],
  ['flag', 'Flag'],
  ['arrowup', 'Arrow up'],
  ['arrowdown', 'Arrow down'],
  ['labelup', 'Label up'],
  ['labeldown', 'Label down'],
  ['square', 'Square'],
  ['diamond', 'Diamond'],
];

const DASHES: Choice[] = [
  ['solid', 'Solid'],
  ['dashed', 'Dashed'],
  ['dotted', 'Dotted'],
];

const LOCATIONS: Choice[] = [
  ['abovebar', 'Above bar'],
  ['belowbar', 'Below bar'],
  ['top', 'Top'],
  ['bottom', 'Bottom'],
  ['absolute', 'Absolute'],
];

const WIDTHS: Choice[] = ['1', '2', '3', '4'].map((width) => [width, `${width} px`]);
const DECIMALS: Choice[] = [
  ['', 'Default'],
  ...['0', '1', '2', '3', '4', '5', '6', '7', '8'].map((digits): Choice => [digits, digits]),
];

/** The opacity of a `#RRGGBBAA` color, in percent. */
export function opacityOf(color: string): number {
  return Math.round((parseInt(color.slice(7, 9) || 'FF', 16) / 255) * 100);
}

/** The color with an opacity in percent, as `#RRGGBBAA`. */
export function withOpacity(color: string, percent: number): string {
  const alpha = Math.round((Math.min(100, Math.max(0, percent)) / 100) * 255);
  return (color.slice(0, 7) + alpha.toString(16).padStart(2, '0')).toUpperCase();
}

export interface StyleTab {
  readonly element: HTMLElement;
  /** Takes the plots and the style to edit, and draws them. */
  show(plots: StylePlot[], style: ScriptStyle): void;
  /** The edited style, without what equals the script's own. */
  value(): ScriptStyle;
  /** Back to the script's own style. */
  reset(): void;
}

/**
 * @param idPrefix Tells the field ids of several forms on one page apart
 * @param edited Called on every change: a whole one, or one still being typed or picked
 */
export function createStyleTab(doc: Document, idPrefix: string, edited: (whole: boolean) => void): StyleTab {
  const element = doc.createElement('div');
  element.setAttribute('role', 'tabpanel');
  let plots: StylePlot[] = [];
  let style: ScriptStyle = {};

  function make<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
    const node = doc.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function plotStyle(id: string): PlotStyle {
    style.plots ??= {};
    return (style.plots[id] ??= {});
  }

  function select(label: string, choices: Choice[], current: string, onPick: (value: string) => void): HTMLSelectElement {
    const field = make('select');
    field.setAttribute('aria-label', label);
    field.title = label;
    // A value outside the choices (a style the form does not know) still shows
    const all = choices.some(([value]) => value === current) ? choices : [[current, current] as const, ...choices];
    for (const [value, text] of all) {
      const option = make('option', '', text);
      option.value = value;
      option.selected = value === current;
      field.appendChild(option);
    }
    field.addEventListener('change', () => onPick(field.value));
    return field;
  }

  function checkbox(label: string, checked: boolean, onSwitch: (on: boolean) => void): HTMLLabelElement {
    const wrap = make('label', 'pi-check');
    const box = make('input');
    box.type = 'checkbox';
    box.checked = checked;
    box.addEventListener('change', () => onSwitch(box.checked));
    wrap.append(box, make('span', '', label));
    return wrap;
  }

  function colorControl(plot: StylePlot, color: StyleColor, changed: (whole: boolean) => void): HTMLElement {
    const name = `${plot.title}: ${color.label}`;
    const wrap = make('span', 'pi-color');
    let now = fullColor(style.plots?.[plot.id]?.colors?.[color.key]) ?? color.color;
    const set = (next: string, whole: boolean): void => {
      now = next.toUpperCase();
      const own = plotStyle(plot.id);
      own.colors = { ...own.colors, [color.key]: now };
      changed(whole);
    };
    if (plot.colors.length > 1) wrap.appendChild(make('span', 'pi-color-name', color.label));
    const picker = make('input');
    picker.type = 'color';
    picker.value = now.slice(0, 7).toLowerCase();
    picker.setAttribute('aria-label', name);
    picker.title = color.label;
    picker.addEventListener('input', () => set(picker.value + now.slice(7), false));
    const opacity = make('input');
    opacity.type = 'number';
    opacity.min = '0';
    opacity.max = '100';
    opacity.step = '5';
    opacity.value = String(opacityOf(now));
    opacity.setAttribute('aria-label', `${name}, opacity in percent`);
    opacity.title = 'Opacity';
    opacity.addEventListener('input', () => {
      const percent = Number(opacity.value);
      if (opacity.value.trim() !== '' && Number.isFinite(percent)) set(withOpacity(now, percent), false);
    });
    wrap.append(picker, opacity, make('span', 'pi-after', '%'));
    return wrap;
  }

  function plotRow(plot: StylePlot): HTMLElement {
    const row = make('div', 'pi-field pi-property pi-plot');
    const own = style.plots?.[plot.id];
    const syncModified = (): void => {
      row.classList.toggle('pi-modified', changedStyle([plot], { plots: { [plot.id]: style.plots?.[plot.id] ?? {} } }).plots !== undefined);
    };
    const changed = (whole: boolean): void => {
      syncModified();
      edited(whole);
    };
    row.appendChild(checkbox(plot.title, own?.visible ?? plot.visible, (on) => {
      plotStyle(plot.id).visible = on;
      changed(true);
    }));

    const control = make('div', 'pi-control');
    for (const color of plot.colors) control.appendChild(colorControl(plot, color, changed));
    if (plot.computed) {
      const note = make('span', 'pi-after', 'Colored by the script');
      note.title = 'The script computes these colors, so they cannot be listed here.';
      control.appendChild(note);
    }
    if (plot.style !== undefined) {
      control.appendChild(select(`${plot.title}: style`, plot.kind === 'shape' ? SHAPES : LINE_STYLES,
        own?.style ?? plot.style, (value) => {
          plotStyle(plot.id).style = value;
          changed(true);
        }));
    }
    if (plot.linestyle !== undefined) {
      control.appendChild(select(`${plot.title}: line style`, DASHES, own?.linestyle ?? plot.linestyle, (value) => {
        plotStyle(plot.id).linestyle = value;
        changed(true);
      }));
    }
    if (plot.linewidth !== undefined) {
      control.appendChild(select(`${plot.title}: line width`, WIDTHS, String(own?.linewidth ?? plot.linewidth), (value) => {
        plotStyle(plot.id).linewidth = Number(value);
        changed(true);
      }));
    }
    if (plot.location !== undefined) {
      control.appendChild(select(`${plot.title}: location`, LOCATIONS, own?.location ?? plot.location, (value) => {
        plotStyle(plot.id).location = value;
        changed(true);
      }));
    }
    if (plot.price !== undefined) {
      const price = make('input');
      price.type = 'number';
      price.step = 'any';
      price.value = String(own?.price ?? plot.price);
      price.title = 'Value';
      price.setAttribute('aria-label', `${plot.title}: value`);
      price.addEventListener('input', () => {
        const value = Number(price.value);
        if (price.value.trim() === '' || !Number.isFinite(value)) return;
        plotStyle(plot.id).price = value;
        changed(false);
      });
      control.appendChild(price);
    }
    if (plot.trackprice !== undefined) {
      control.appendChild(checkbox('Price line', own?.trackprice ?? plot.trackprice, (on) => {
        plotStyle(plot.id).trackprice = on;
        changed(true);
      }));
    }
    row.appendChild(control);

    const revert = make('button', 'pi-revert', '↺');
    revert.type = 'button';
    revert.title = 'Revert to the script\'s style';
    revert.setAttribute('aria-label', `${plot.title}: revert to the script's style`);
    revert.addEventListener('click', () => {
      delete style.plots?.[plot.id];
      row.replaceWith(plotRow(plot));
      edited(true);
    });
    row.append(revert, make('span', 'pi-help pi-empty-help'));
    syncModified();
    return row;
  }

  function valuesSection(): HTMLElement {
    const section = make('div', 'pi-group');
    section.appendChild(make('h3', '', 'Values'));
    const precision = make('div', 'pi-field');
    const label = make('label', '', 'Precision');
    label.htmlFor = `${idPrefix}_s_precision`;
    const field = select('Precision', DECIMALS, style.precision === undefined ? '' : String(style.precision), (value) => {
      if (value === '') delete style.precision;
      else style.precision = Number(value);
      edited(true);
    });
    field.id = label.htmlFor;
    precision.append(label, field);
    const line = make('div', 'pi-field');
    line.appendChild(checkbox('Values in the status line', style.statusLine !== false, (on) => {
      if (on) delete style.statusLine;
      else style.statusLine = false;
      edited(true);
    }));
    section.append(precision, line);
    return section;
  }

  function draw(): void {
    element.textContent = '';
    if (plots.length === 0) {
      element.appendChild(make('div', 'pi-empty', 'This script draws no plots.'));
      return;
    }
    const section = make('div', 'pi-group');
    section.appendChild(make('h3', '', 'Plots'));
    for (const plot of plots) section.appendChild(plotRow(plot));
    element.append(section, valuesSection());
  }

  return {
    element,
    show(nextPlots, nextStyle): void {
      plots = nextPlots;
      style = JSON.parse(JSON.stringify(nextStyle)) as ScriptStyle;
      draw();
    },
    value: () => changedStyle(plots, style),
    reset(): void {
      style = {};
      draw();
    },
  };
}
