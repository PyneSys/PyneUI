/**
 * The inputs form: a script's `InputSpec` list as a grouped form (int/float/price
 * -> number with a stepper, bool -> checkbox, options/enum/source -> select,
 * color -> picker and hex text, time -> date and time in UTC, the rest -> text).
 * A strategy gets a TradingView-style Properties tab, where every field shows
 * whether it overrides the script's own declaration, and a script whose chart
 * reported its plots a Style tab (see `styleTab.ts`).
 *
 * The form posts the edited values to its host on Save, or after every edit when
 * the host offers that and the user keeps it on; what the host does with them
 * (write the `.toml`, run the script again) is the host's business.
 */
import type { Host } from '../host';
import {
  INPUTS_PROTOCOL,
  type InputSpec,
  type InputsInMessage,
  type InputsOutMessage,
  type InputsPayload,
  type InputsTab,
  type InputValue,
  type PropertyState,
} from './messages';
import { changedStyle, type StylePlot } from '../chart/scriptStyle';
import { installInputsStyle } from './style';
import { createStyleTab } from './styleTab';
import {
  choicesOf,
  fieldToTime,
  isNumericType,
  isReadOnly,
  timeToField,
  toHex6,
  typedNumber,
  typedValue,
  withPickedColor,
} from './values';

export interface InputsFormOptions {
  /** The Save button's label */
  saveLabel?: string;
  /** What the Save button shows for a moment after the host confirmed */
  savedLabel?: string;
  /** Adds a checkbox that makes the form save every edit by itself, without the Save button */
  autoSave?: AutoSaveOptions;
}

export interface AutoSaveOptions {
  /** The checkbox's label */
  label: string;
  /** Whether it is on when the form opens */
  enabled: boolean;
  /** Called when the user switches it */
  onToggle?(enabled: boolean): void;
}

export interface InputsForm {
  /** Saves an edit that still waits for a pause in typing, before the host closes the form. */
  flush(): void;
  /** Removes the form and its listeners. */
  destroy(): void;
}

/** What a save posts */
type SavedValues = Pick<Extract<InputsOutMessage, { type: 'save' }>, 'values' | 'properties' | 'style'>;

interface PropertyOption {
  value: string;
  label: string;
}

/** One Properties row: a number, checkbox or choice, optionally with a unit
 * select (order size type, commission type) that belongs to the same setting. */
interface PropertyField {
  key: string;
  label: string;
  kind: 'float' | 'int' | 'bool' | 'select';
  min?: number;
  suffix?: string;
  tooltip?: string;
  /** The choices of a `select` field. */
  options?: PropertyOption[];
  unit?: { key: string; options: PropertyOption[] };
}

/** The settings TradingView's Properties tab offers that PyneCore backtests
 * honour. Currency is left out (conversion needs an FX rate feed), so are the
 * settings PyneCore does not read (risk-free rate, limit-price verification,
 * standard-OHLC fills) and the realtime-only recalculation modes. */
const PROPERTY_GROUPS: { name: string; fields: PropertyField[] }[] = [
  {
    name: 'Capital',
    fields: [{ key: 'initial_capital', label: 'Initial capital', kind: 'float', min: 0 }],
  },
  {
    name: 'Orders',
    fields: [
      {
        key: 'default_qty_value',
        label: 'Order size',
        kind: 'float',
        min: 0,
        tooltip: 'Size of an order that does not specify its own quantity.',
        unit: {
          key: 'default_qty_type',
          options: [
            { value: 'fixed', label: 'Contracts' },
            { value: 'cash', label: 'Cash' },
            { value: 'percent_of_equity', label: '% of equity' },
          ],
        },
      },
      {
        key: 'pyramiding',
        label: 'Pyramiding',
        kind: 'int',
        min: 1,
        suffix: 'orders',
        tooltip: 'How many entries the strategy may open in the same direction.',
      },
    ],
  },
  {
    name: 'Costs',
    fields: [
      {
        key: 'commission_value',
        label: 'Commission',
        kind: 'float',
        min: 0,
        unit: {
          key: 'commission_type',
          options: [
            { value: 'percent', label: '% of order value' },
            { value: 'cash_per_contract', label: 'Cash per contract' },
            { value: 'cash_per_order', label: 'Cash per order' },
          ],
        },
      },
      {
        key: 'slippage',
        label: 'Slippage',
        kind: 'int',
        min: 0,
        suffix: 'ticks',
        tooltip: 'Ticks added against the strategy to the fill price of market and stop orders.',
      },
      {
        key: 'spread_type',
        label: 'Spread',
        kind: 'select',
        options: [
          { value: 'none', label: 'Not charged' },
          { value: 'trade', label: 'Orders trigger on their own side' },
          { value: 'opposite', label: 'Stops trigger on the opposite side' },
        ],
        tooltip:
          'Charges the bid/ask spread: buys fill at the ask, sells at the bid. The spread of each bar ' +
          'comes from its ask side, which only data downloaded with the ask has (Capital.com always, ' +
          'cTrader with the "Ask side" option). Bars without it use the symbol\'s average spread ' +
          '(avg_spread in its symbol info), or no spread when that is missing too. ' +
          '"Own side": buy limits and stops trigger on the ask, sells on the bid. ' +
          '"Opposite side": stops trigger on the other side (a buy stop on the bid, a sell stop on the ask), ' +
          'so they fill one spread beyond their price; limits stay on their own side.',
      },
    ],
  },
  {
    name: 'Margin',
    fields: [
      {
        key: 'margin_long',
        label: 'Margin for long positions',
        kind: 'float',
        min: 0,
        suffix: '%',
        tooltip: 'Share of a long position\'s value the equity must cover. 0 turns margin calls off.',
      },
      {
        key: 'margin_short',
        label: 'Margin for short positions',
        kind: 'float',
        min: 0,
        suffix: '%',
        tooltip: 'Share of a short position\'s value the equity must cover. 0 turns margin calls off.',
      },
    ],
  },
  {
    name: 'Recalculate',
    fields: [
      {
        key: 'calc_on_order_fills',
        label: 'After order is filled',
        kind: 'bool',
        tooltip: 'Runs the script once more within the bar after each order fill.',
      },
    ],
  },
  {
    name: 'Fill orders',
    fields: [
      {
        key: 'process_orders_on_close',
        label: 'On bar close',
        kind: 'bool',
        tooltip: 'Fills market orders at the close of the bar that placed them instead of the next open.',
      },
      {
        key: 'use_bar_magnifier',
        label: 'Using bar magnifier',
        kind: 'bool',
        tooltip:
          'Checks order fills against the lower-timeframe bars when the chart runs on a higher timeframe than its data.',
      },
    ],
  },
];

/** Every strategy property the Properties tab edits. */
export const PROPERTY_KEYS: readonly string[] = PROPERTY_GROUPS.flatMap((g) =>
  g.fields.flatMap((f) => (f.unit ? [f.key, f.unit.key] : [f.key]))
);

/** The theme tokens the help bubble uses */
const TIP_TOKENS = [
  '--pc-font-family',
  '--pc-foreground',
  '--pc-editorHoverWidget-background',
  '--pc-editorHoverWidget-foreground',
  '--pc-editorHoverWidget-border',
  '--pc-widget-shadow',
];

/** How long an automatic save waits for the next keystroke or step of a value being edited */
const AUTO_SAVE_MS = 500;

/** Tells the field ids of several forms on one page apart. */
let formCount = 0;

/** Builds an element with a class and optional text. */
function el<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * Mounts the form into `container` and talks to `host`. The form posts `ready`
 * once it listens; the host answers with `data`.
 */
export function mountInputsForm(
  container: HTMLElement,
  host: Host<InputsOutMessage, InputsInMessage>,
  options: InputsFormOptions = {}
): InputsForm {
  const doc = container.ownerDocument;
  const win = doc.defaultView ?? window;
  installInputsStyle(doc);
  const idPrefix = `pi${++formCount}`;
  const saveLabel = options.saveLabel ?? 'Save';
  const savedLabel = options.savedLabel ?? 'Saved';

  const root = el(doc, 'div', 'pyne-inputs');
  const top = el(doc, 'div', 'pi-top');
  const header = el(doc, 'div', 'pi-header');
  const titleEl = el(doc, 'div', 'pi-title', 'Loading…');
  const actions = el(doc, 'div', 'pi-actions');
  const resetBtn = el(doc, 'button', 'pi-secondary', 'Reset to defaults');
  resetBtn.type = 'button';
  resetBtn.hidden = true;
  // Both labels sit in the button, one of them hidden, so it keeps its width when it says it saved
  const saveBtn = el(doc, 'button', 'pi-save');
  saveBtn.type = 'button';
  saveBtn.hidden = true;
  const saveText = el(doc, 'span', undefined, saveLabel);
  const savedText = el(doc, 'span', 'pi-off', savedLabel);
  savedText.setAttribute('aria-hidden', 'true');
  saveBtn.append(saveText, savedText);
  actions.append(resetBtn, saveBtn);
  header.append(titleEl);
  const auto = options.autoSave;
  let autoOn = auto?.enabled ?? false;
  const autoEl = el(doc, 'label', 'pi-auto');
  autoEl.hidden = true;
  if (auto) {
    const autoBox = el(doc, 'input');
    autoBox.type = 'checkbox';
    autoBox.checked = autoOn;
    autoBox.addEventListener('change', () => {
      autoOn = autoBox.checked;
      clearTimeout(autoTimer);
      autoTimer = undefined;
      showActions();
      auto.onToggle?.(autoOn);
      if (autoOn) autoSave();
    });
    autoEl.append(autoBox, el(doc, 'span', undefined, auto.label));
    header.classList.add('pi-wrap');
    header.append(autoEl);
  }
  header.append(actions);
  const tabsEl = el(doc, 'div', 'pi-tabs');
  tabsEl.setAttribute('role', 'tablist');
  tabsEl.hidden = true;
  const tabInputsBtn = el(doc, 'button', undefined, 'Inputs');
  const tabPropertiesBtn = el(doc, 'button', undefined, 'Properties');
  const tabStyleBtn = el(doc, 'button', undefined, 'Style');
  for (const tab of [tabInputsBtn, tabPropertiesBtn, tabStyleBtn]) {
    tab.type = 'button';
    tab.setAttribute('role', 'tab');
  }
  tabsEl.append(tabInputsBtn, tabPropertiesBtn, tabStyleBtn);
  const statusEl = el(doc, 'div', 'pi-status');
  statusEl.setAttribute('role', 'status');
  statusEl.hidden = true;
  top.append(header, tabsEl, statusEl);
  const warningEl = el(doc, 'div', 'pi-warning');
  warningEl.hidden = true;
  const inputsPaneEl = el(doc, 'div');
  inputsPaneEl.setAttribute('role', 'tabpanel');
  const fieldsEl = el(doc, 'div');
  const emptyEl = el(doc, 'div', 'pi-empty', 'This script declares no inputs.');
  emptyEl.hidden = true;
  inputsPaneEl.append(fieldsEl, emptyEl);
  const propertiesPaneEl = el(doc, 'div');
  propertiesPaneEl.setAttribute('role', 'tabpanel');
  propertiesPaneEl.hidden = true;
  const styleTab = createStyleTab(doc, idPrefix, (whole) => edited(whole));
  styleTab.element.hidden = true;
  root.append(top, warningEl, inputsPaneEl, propertiesPaneEl, styleTab.element);
  container.appendChild(root);

  let specs: InputSpec[] = [];
  const values = new Map<string, InputValue>();
  let properties: Record<string, PropertyState> | null = null;
  const propValues = new Map<string, InputValue>();
  let stylePlots: StylePlot[] | null = null;
  let activeTab: InputsTab = 'inputs';
  let flashTimer: ReturnType<typeof setTimeout> | undefined;
  let autoTimer: ReturnType<typeof setTimeout> | undefined;
  // What the fields were drawn from, the values the host sent last, and the ones drawn or saved last;
  // the Style tab has its own, as new plots arrive while the user edits the inputs
  let drawnFields = '';
  let hostValues = '';
  let settledValues = '';
  let drawnPlots = '';
  let hostStyle = '';
  let settledStyle = '';

  const stopListening = host.onMessage((msg) => {
    if (msg.type === 'data') {
      render(msg.payload);
    } else if (msg.type === 'showTab') {
      showTab(msg.tab);
    } else if (msg.type === 'saved') {
      showStatus(msg.note ?? '', true);
      flashSave();
    } else if (msg.type === 'error') {
      showStatus(msg.message);
    }
  });

  saveBtn.addEventListener('click', () => {
    statusEl.hidden = true;
    save();
  });

  // Leaving a field ends its edit
  root.addEventListener('focusout', flush);

  /** The line under the header: a note, or by default an error; an empty text hides it */
  function showStatus(text: string, note = false): void {
    statusEl.textContent = text;
    statusEl.classList.toggle('pi-note', note);
    statusEl.hidden = !text;
  }

  /** The values to save. A read-only input keeps its default, which a run would refuse as an override. */
  function collect(from = values, fromProps = propValues): SavedValues {
    const out: SavedValues = { values: {} };
    for (const spec of specs) {
      const value = from.get(spec.name);
      if (value !== undefined && !isReadOnly(spec)) out.values[spec.name] = value;
    }
    if (properties) {
      out.properties = {};
      for (const key of PROPERTY_KEYS) {
        const value = fromProps.get(key);
        if (value !== undefined) out.properties[key] = value;
      }
    }
    return out;
  }

  function save(): void {
    const out = collect();
    settledValues = JSON.stringify(out);
    if (stylePlots) out.style = styleTab.value();
    settledStyle = JSON.stringify(out.style ?? {});
    host.post({ type: 'save', ...out });
  }

  /** Saves the values unless they are the ones drawn or saved last */
  function autoSave(): void {
    clearTimeout(autoTimer);
    autoTimer = undefined;
    const styled = stylePlots !== null && JSON.stringify(styleTab.value()) !== settledStyle;
    if (styled || JSON.stringify(collect()) !== settledValues) save();
  }

  /** The user changed a value: a whole one, or one still being typed, stepped or picked */
  function edited(whole: boolean): void {
    if (!autoOn) return;
    clearTimeout(autoTimer);
    if (whole) autoSave();
    else autoTimer = setTimeout(autoSave, AUTO_SAVE_MS);
  }

  function flush(): void {
    if (autoTimer !== undefined) autoSave();
  }

  function setValue(spec: InputSpec, value: InputValue, whole: boolean): void {
    values.set(spec.name, value);
    edited(whole);
  }

  /** The Save button gives way to the automatic save; neither shows for a script without settings */
  function showActions(): void {
    const editable = specs.length > 0 || propValues.size > 0 || stylePlots !== null;
    autoEl.hidden = !auto || !editable;
    saveBtn.hidden = autoOn || !editable;
  }

  resetBtn.addEventListener('click', () => {
    if (activeTab === 'properties') {
      for (const key of propValues.keys()) revertProperty(key);
      renderProperties();
      edited(true);
      return;
    }
    if (activeTab === 'style') {
      styleTab.reset();
      edited(true);
      return;
    }
    for (const spec of specs) {
      if (spec.defval !== null) values.set(spec.name, spec.defval);
      else values.delete(spec.name);
    }
    renderFields();
    edited(true);
  });

  tabInputsBtn.addEventListener('click', () => showTab('inputs'));
  tabPropertiesBtn.addEventListener('click', () => showTab('properties'));
  tabStyleBtn.addEventListener('click', () => showTab('style'));

  function render(payload: InputsPayload): void {
    specs = payload.inputs;
    properties = payload.properties ?? null;
    stylePlots = payload.style?.plots ?? null;
    const sentStyle = payload.style?.value ?? {};
    titleEl.textContent = payload.script;
    titleEl.title = payload.script;
    warningEl.hidden = !payload.warning;
    warningEl.textContent = payload.warning ?? '';

    const sent = new Map<string, InputValue>();
    for (const spec of specs) {
      const v = payload.values[spec.name];
      if (v !== undefined && !isReadOnly(spec)) sent.set(spec.name, v);
      else if (spec.defval !== null) sent.set(spec.name, spec.defval);
    }
    const sentProps = new Map<string, InputValue>();
    for (const key of shownPropertyKeys()) {
      const value = properties?.[key]?.value;
      if (value !== null && value !== undefined) sentProps.set(key, value);
    }

    const fields = JSON.stringify([specs, properties && shownPropertyKeys().map((key) => [key, properties?.[key]?.default])]);
    const sentValues = JSON.stringify(collect(sent, sentProps));
    // The host repeats itself or confirms a save: the fields stay, with the focus and what was typed since
    const knownValues = fields === drawnFields && [hostValues, settledValues].includes(sentValues);
    hostValues = sentValues;
    const plots = JSON.stringify(stylePlots);
    const newStyle = JSON.stringify(changedStyle(stylePlots ?? [], sentStyle));
    const knownStyle = plots === drawnPlots && [hostStyle, settledStyle].includes(newStyle);
    if (!knownStyle) {
      // New plots under a style not saved yet: the user's edits stay
      const unsaved = knownValues && drawnPlots !== 'null' && JSON.stringify(styleTab.value()) !== settledStyle;
      const shown = unsaved && [hostStyle, settledStyle].includes(newStyle) ? styleTab.value() : sentStyle;
      drawnPlots = plots;
      settledStyle = newStyle;
      styleTab.show(stylePlots ?? [], shown);
    }
    hostStyle = newStyle;
    if (knownValues && knownStyle) {
      if (payload.tab) showTab(payload.tab);
      return;
    }

    if (!knownValues) {
      clearTimeout(autoTimer);
      autoTimer = undefined;
      drawnFields = fields;
      settledValues = sentValues;
      values.clear();
      for (const [name, value] of sent) values.set(name, value);
      propValues.clear();
      for (const [key, value] of sentProps) propValues.set(key, value);
      statusEl.hidden = true;
      emptyEl.hidden = specs.length > 0;
      renderFields();
      renderProperties();
    }
    tabsEl.hidden = !properties && !stylePlots;
    tabPropertiesBtn.hidden = !properties;
    tabStyleBtn.hidden = !stylePlots;
    showActions();
    // A payload that names no tab keeps the one open, as after a save
    const kept = activeTab === 'inputs' && specs.length === 0 ? (properties ? 'properties' : 'style') : activeTab;
    showTab(payload.tab ?? kept);
  }

  function showTab(tab: InputsTab): void {
    const shown = tab === 'properties' ? properties : tab === 'style' ? stylePlots : null;
    activeTab = shown ? tab : 'inputs';
    const tabs = [
      ['inputs', tabInputsBtn, inputsPaneEl, specs.length],
      ['properties', tabPropertiesBtn, propertiesPaneEl, propValues.size],
      ['style', tabStyleBtn, styleTab.element, stylePlots?.length ?? 0],
    ] as const;
    for (const [name, button, pane, settings] of tabs) {
      const active = name === activeTab;
      button.setAttribute('aria-selected', String(active));
      pane.hidden = !active;
      if (active) resetBtn.hidden = settings === 0;
    }
    hideTip();
  }

  /** Every setting key the Properties tab edits (value fields and their unit
   * selects) that the host reported. */
  function shownPropertyKeys(): string[] {
    return PROPERTY_KEYS.filter((key) => properties?.[key] !== undefined);
  }

  function isOverridden(key: string): boolean {
    return propValues.has(key) && propValues.get(key) !== properties?.[key]?.default;
  }

  function revertProperty(key: string): void {
    const def = properties?.[key]?.default;
    if (def !== null && def !== undefined && propValues.has(key)) propValues.set(key, def);
  }

  function renderProperties(): void {
    propertiesPaneEl.textContent = '';
    for (const group of PROPERTY_GROUPS) {
      const fields = group.fields.filter((f) => propValues.has(f.key));
      if (fields.length === 0) continue;
      const section = el(doc, 'div', 'pi-group');
      section.appendChild(el(doc, 'h3', undefined, group.name));
      for (const field of fields) section.appendChild(propertyRow(field));
      propertiesPaneEl.appendChild(section);
    }
  }

  function propertyRow(field: PropertyField): HTMLElement {
    const keys = [field.key, ...(field.unit && propValues.has(field.unit.key) ? [field.unit.key] : [])];
    const row = el(doc, 'div', 'pi-field pi-property');
    const syncModified = (): void => {
      row.classList.toggle('pi-modified', keys.some(isOverridden));
    };

    const label = el(doc, 'label', undefined, field.label);
    label.htmlFor = `${idPrefix}_p_${field.key}`;
    row.appendChild(label);

    const control = el(doc, 'div', 'pi-control');
    control.appendChild(propertyControl(field, syncModified));
    if (field.kind !== 'bool' && (field.suffix || (field.unit && propValues.has(field.unit.key)))) {
      const after = el(doc, 'span', 'pi-after');
      if (field.unit && propValues.has(field.unit.key)) {
        after.appendChild(unitSelect(field.unit, syncModified));
      } else if (field.suffix) {
        after.textContent = field.suffix;
      }
      control.appendChild(after);
    }
    row.appendChild(control);

    const revert = el(doc, 'button', 'pi-revert', '↺');
    revert.type = 'button';
    revert.title = `Revert to the script's value (${keys.map(describeDefault).join(' ')})`;
    revert.setAttribute('aria-label', revert.title);
    revert.addEventListener('click', () => {
      for (const key of keys) revertProperty(key);
      row.replaceWith(propertyRow(field));
      edited(true);
    });
    row.appendChild(revert);

    row.appendChild(helpIcon(field.tooltip ?? null));
    syncModified();
    return row;
  }

  /** A setting's declared value for display; a unit shows its option label. */
  function describeDefault(key: string): string {
    const def = properties?.[key]?.default;
    const all = PROPERTY_GROUPS.flatMap((g) => g.fields);
    const choices = all.find((f) => f.unit?.key === key)?.unit?.options ?? all.find((f) => f.key === key)?.options;
    const label = choices?.find((o) => o.value === def)?.label;
    return label ?? (def === null || def === undefined ? 'none' : String(def));
  }

  function propertyControl(field: PropertyField, onChange: () => void): HTMLElement {
    const id = `${idPrefix}_p_${field.key}`;
    const current = propValues.get(field.key);

    if (field.kind === 'bool') {
      const cb = el(doc, 'input');
      cb.type = 'checkbox';
      cb.id = id;
      cb.checked = current === true;
      cb.addEventListener('change', () => {
        propValues.set(field.key, cb.checked);
        onChange();
        edited(true);
      });
      return cb;
    }

    if (field.kind === 'select') {
      const select = el(doc, 'select');
      select.id = id;
      for (const opt of field.options ?? []) {
        const o = el(doc, 'option', undefined, opt.label);
        o.value = opt.value;
        o.selected = opt.value === String(current);
        select.appendChild(o);
      }
      select.addEventListener('change', () => {
        propValues.set(field.key, select.value);
        onChange();
        edited(true);
      });
      return select;
    }

    const num = el(doc, 'input');
    num.type = 'number';
    num.id = id;
    if (field.min !== undefined) num.min = String(field.min);
    num.step = field.kind === 'int' ? '1' : 'any';
    num.value = current !== undefined ? String(current) : '';
    num.addEventListener('input', () => {
      const n = Number(num.value);
      if (num.value.trim() !== '' && Number.isFinite(n)) {
        propValues.set(field.key, field.kind === 'int' ? Math.trunc(n) : n);
        onChange();
        edited(false);
      }
    });
    return num;
  }

  function unitSelect(unit: NonNullable<PropertyField['unit']>, onChange: () => void): HTMLElement {
    const select = el(doc, 'select');
    select.setAttribute('aria-label', unit.key.replace(/_/g, ' '));
    const current = String(propValues.get(unit.key));
    for (const opt of unit.options) {
      const o = el(doc, 'option', undefined, opt.label);
      o.value = opt.value;
      o.selected = opt.value === current;
      select.appendChild(o);
    }
    select.addEventListener('change', () => {
      propValues.set(unit.key, select.value);
      onChange();
      edited(true);
    });
    return select;
  }

  function renderFields(): void {
    fieldsEl.textContent = '';
    // Keep the declaration order while grouping by `group`
    const groups: { name: string; specs: InputSpec[] }[] = [];
    const byName = new Map<string, InputSpec[]>();
    for (const spec of specs) {
      const g = spec.group ?? '';
      let bucket = byName.get(g);
      if (!bucket) {
        bucket = [];
        byName.set(g, bucket);
        groups.push({ name: g, specs: bucket });
      }
      bucket.push(spec);
    }

    for (const group of groups) {
      const section = el(doc, 'div', 'pi-group');
      if (group.name) section.appendChild(el(doc, 'h3', undefined, group.name));
      for (const spec of group.specs) section.appendChild(fieldRow(spec));
      fieldsEl.appendChild(section);
    }
  }

  function fieldRow(spec: InputSpec): HTMLElement {
    const row = el(doc, 'div', 'pi-field');
    const label = el(doc, 'label', undefined, spec.title || spec.name);
    label.htmlFor = `${idPrefix}_f_${spec.name}`;
    row.appendChild(label);

    const control = el(doc, 'div', 'pi-control');
    const input = makeControl(spec);
    if (isReadOnly(spec)) {
      const fields = input.matches('input, select, button')
        ? [input]
        : Array.from(input.querySelectorAll<HTMLElement>('input, select, button'));
      for (const field of fields) (field as HTMLInputElement).disabled = true;
      row.title = spec.fixed
        ? 'This input names a plot, so it keeps its default.'
        : 'The limits of this input could not be read from the script, so it keeps its default.';
    }
    control.appendChild(input);
    row.appendChild(control);

    row.appendChild(helpIcon(spec.tooltip));
    return row;
  }

  /** The trailing `?` help bubble, or an empty spacer keeping the column aligned. */
  function helpIcon(tooltip: string | null): HTMLElement {
    const help = el(doc, 'span', 'pi-help');
    if (tooltip) {
      help.textContent = '?';
      help.setAttribute('role', 'button');
      help.setAttribute('tabindex', '0');
      help.setAttribute('aria-label', tooltip);
      attachTooltip(help, tooltip);
    } else {
      help.classList.add('pi-empty-help');
    }
    return help;
  }

  let activeTip: HTMLElement | null = null;
  let pinned = false;

  function hideTip(): void {
    if (activeTip) {
      activeTip.remove();
      activeTip = null;
    }
    pinned = false;
  }

  function showTip(anchor: HTMLElement, text: string): void {
    if (activeTip) activeTip.remove();
    const tip = el(doc, 'div', 'pyne-inputs-tip', text);
    // The bubble lives in the body, outside the element a host may have set the theme on
    const theme = win.getComputedStyle(root);
    for (const name of TIP_TOKENS) {
      const value = theme.getPropertyValue(name);
      if (value) tip.style.setProperty(name, value);
    }
    doc.body.appendChild(tip);
    const r = anchor.getBoundingClientRect();
    const margin = 8;
    // Below the icon; above it when it would leave the viewport
    let topPx = r.bottom + 6;
    if (topPx + tip.offsetHeight > win.innerHeight - margin) {
      topPx = Math.max(margin, r.top - tip.offsetHeight - 6);
    }
    // Right-aligned to the icon, kept in view
    let left = r.right - tip.offsetWidth;
    left = Math.max(margin, Math.min(left, win.innerWidth - tip.offsetWidth - margin));
    tip.style.top = `${topPx}px`;
    tip.style.left = `${left}px`;
    activeTip = tip;
  }

  /** TradingView-style help: hover previews it, a click pins it open. */
  function attachTooltip(anchor: HTMLElement, text: string): void {
    anchor.addEventListener('mouseenter', () => {
      if (!pinned) showTip(anchor, text);
    });
    anchor.addEventListener('mouseleave', () => {
      if (!pinned) hideTip();
    });
    anchor.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (pinned && activeTip) {
        hideTip();
      } else {
        showTip(anchor, text);
        pinned = true;
      }
    });
    anchor.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        showTip(anchor, text);
        pinned = true;
      } else if (ev.key === 'Escape') {
        hideTip();
      }
    });
  }

  const unpin = (): void => {
    if (pinned) hideTip();
  };
  doc.addEventListener('click', unpin);

  function makeControl(spec: InputSpec): HTMLElement {
    const id = `${idPrefix}_f_${spec.name}`;
    const current = values.get(spec.name);
    const choices = choicesOf(spec);

    if (choices) {
      const select = el(doc, 'select');
      select.id = id;
      if (current === undefined) {
        const none = el(doc, 'option', undefined, '');
        none.value = '';
        none.disabled = true;
        none.selected = true;
        select.appendChild(none);
      } else if (!choices.some((opt) => String(opt) === String(current))) {
        // A value outside the choices (an `ask` source, a value the script no longer offers) still shows
        const kept = el(doc, 'option', undefined, String(current));
        kept.value = String(current);
        kept.selected = true;
        select.appendChild(kept);
      }
      for (const opt of choices) {
        const o = el(doc, 'option', undefined, String(opt));
        o.value = String(opt);
        if (current !== undefined && String(opt) === String(current)) o.selected = true;
        select.appendChild(o);
      }
      select.addEventListener('change', () => setValue(spec, typedValue(spec, select.value), true));
      return select;
    }

    if (spec.type === 'bool') {
      const cb = el(doc, 'input');
      cb.type = 'checkbox';
      cb.id = id;
      cb.checked = current === true;
      cb.addEventListener('change', () => setValue(spec, cb.checked, true));
      return cb;
    }

    if (isNumericType(spec.type)) return numberControl(spec, id, current);

    if (spec.type === 'time') {
      const field = el(doc, 'input');
      field.type = 'datetime-local';
      field.id = id;
      field.step = '1';
      field.value = timeToField(current);
      field.title = 'UTC';
      field.addEventListener('input', () => {
        const ms = fieldToTime(field.value);
        if (ms !== null) setValue(spec, ms, false);
      });
      return field;
    }

    if (spec.type === 'color') {
      const wrap = el(doc, 'div', 'pi-control');
      const picker = el(doc, 'input');
      picker.type = 'color';
      picker.id = id;
      picker.value = toHex6(current);
      const text = el(doc, 'input');
      text.type = 'text';
      text.value = current !== undefined ? String(current) : '';
      text.setAttribute('aria-label', `${spec.title ?? spec.name} (hex)`);
      picker.addEventListener('input', () => {
        const next = withPickedColor(values.get(spec.name), picker.value);
        text.value = next;
        setValue(spec, next, false);
      });
      text.addEventListener('input', () => {
        setValue(spec, text.value, false);
        const hex = toHex6(text.value);
        if (hex) picker.value = hex;
      });
      wrap.append(picker, text);
      return wrap;
    }

    // string, symbol, timeframe, session, text_area, and any unknown type
    const txt = el(doc, 'input');
    txt.type = 'text';
    txt.id = id;
    txt.value = current !== undefined ? String(current) : '';
    txt.addEventListener('input', () => setValue(spec, txt.value, false));
    return txt;
  }

  function numberControl(spec: InputSpec, id: string, current: InputValue | undefined): HTMLElement {
    const num = el(doc, 'input');
    num.type = 'number';
    num.id = id;
    if (spec.minval !== null) num.min = String(spec.minval);
    if (spec.maxval !== null) num.max = String(spec.maxval);
    // Pine's step is an increment, not HTML's grid anchored at minval
    num.step = 'any';
    num.value = current !== undefined ? String(current) : '';
    num.addEventListener('input', () => {
      const n = typedNumber(spec, num.value);
      if (n !== null) setValue(spec, n, false);
    });
    const wrap = el(doc, 'div', 'pi-numeric');
    wrap.appendChild(num);
    const stepper = el(doc, 'div', 'pi-stepper');
    const step = spec.step !== null && spec.step > 0 ? spec.step : 1;
    const increment = (direction: number): void => {
      const now = num.value.trim() === '' ? Number(spec.defval ?? 0) : num.valueAsNumber;
      if (!Number.isFinite(now)) return;
      // The browser's decimal stepping, from the CURRENT value and without a
      // min/max grid; the declared bounds are applied afterwards
      const calculation = el(doc, 'input');
      calculation.type = 'number';
      calculation.step = String(step);
      calculation.setAttribute('value', String(now));
      calculation.stepUp(direction);
      let next = calculation.valueAsNumber;
      if (spec.minval !== null) next = Math.max(spec.minval, next);
      if (spec.maxval !== null) next = Math.min(spec.maxval, next);
      if (!Number.isFinite(next)) return;
      num.value = String(next);
      num.dispatchEvent(new Event('input', { bubbles: true }));
    };
    num.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      increment(event.key === 'ArrowUp' ? 1 : -1);
    });
    for (const direction of [1, -1]) {
      const button = el(doc, 'button', undefined, direction === 1 ? '▴' : '▾');
      button.type = 'button';
      button.tabIndex = -1;
      button.setAttribute('aria-label', `${direction === 1 ? 'Increase' : 'Decrease'} ${spec.title ?? spec.name}`);
      let repeat: ReturnType<typeof setTimeout> | undefined;
      const stop = (): void => {
        clearTimeout(repeat);
        repeat = undefined;
      };
      button.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || button.disabled) return;
        event.preventDefault();
        num.focus();
        button.setPointerCapture(event.pointerId);
        increment(direction);
        const tick = (): void => {
          if (!button.isConnected) {
            stop();
            return;
          }
          increment(direction);
          repeat = setTimeout(tick, 75);
        };
        repeat = setTimeout(tick, 400);
      });
      button.addEventListener('pointerup', stop);
      button.addEventListener('pointercancel', stop);
      button.addEventListener('lostpointercapture', stop);
      button.addEventListener('click', (event) => {
        // A keyboard or assistive click has no pointerdown that applied the step
        if (event.detail === 0) increment(direction);
      });
      stepper.appendChild(button);
    }
    wrap.appendChild(stepper);
    return wrap;
  }

  /** The button says the host saved, for a moment */
  function flashSave(): void {
    clearTimeout(flashTimer);
    const show = (saved: boolean): void => {
      saveText.classList.toggle('pi-off', saved);
      savedText.classList.toggle('pi-off', !saved);
      saveText.toggleAttribute('aria-hidden', saved);
      savedText.toggleAttribute('aria-hidden', !saved);
      saveBtn.disabled = saved;
    };
    show(true);
    flashTimer = setTimeout(() => show(false), 1200);
  }

  // Enter ends the edit of a one-line field
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') flush();
  });

  host.post({ type: 'ready', protocol: INPUTS_PROTOCOL });

  return {
    flush,
    destroy(): void {
      stopListening();
      clearTimeout(autoTimer);
      root.removeEventListener('focusout', flush);
      doc.removeEventListener('click', unpin);
      clearTimeout(flashTimer);
      hideTip();
      root.remove();
    },
  };
}
