/**
 * The value rules of the inputs form, apart from the DOM: which inputs are
 * editable, and how an edited value is typed before the host gets it.
 */
import type { InputSpec, InputValue } from './messages';

/** The series a source input can take. */
export const SOURCES = ['open', 'high', 'low', 'close', 'volume', 'hl2', 'hlc3', 'ohlc4', 'hlcc4'] as const;

/** Numeric types the form edits with a number field. */
export function isNumericType(type: string): boolean {
  return type === 'int' || type === 'float' || type === 'price';
}

/** Types whose value is a whole number. */
function isIntegralType(type: string): boolean {
  return type === 'int' || type === 'time';
}

/** The fields an input's value is checked against, by type. */
function constraintFields(type: string): string[] {
  if (isNumericType(type) || type === 'time') return ['minval', 'maxval', 'options'];
  if (type === 'enum') return ['members', 'options'];
  if (type === 'bool' || type === 'color' || type === 'source') return [];
  return ['options'];
}

/**
 * Whether the input's value cannot be changed: it names a plot, or a bound it
 * is checked against could not be resolved, so no other value can be checked.
 */
export function isReadOnly(spec: InputSpec): boolean {
  if (spec.fixed) return true;
  const unresolved = spec.unresolved ?? [];
  return constraintFields(spec.type).some((field) => unresolved.includes(field));
}

/** The choices of a select, or null for a free value. */
export function choicesOf(spec: InputSpec): InputValue[] | null {
  if (spec.options && spec.options.length > 0) return spec.options;
  if (spec.type === 'source') return [...SOURCES];
  return null;
}

/** The value a select or text field's string stands for, typed by the input. */
export function typedValue(spec: InputSpec, raw: string): InputValue {
  if (isNumericType(spec.type) || spec.type === 'time') {
    const n = Number(raw);
    return isIntegralType(spec.type) ? Math.trunc(n) : n;
  }
  if (spec.type === 'bool') return raw === 'true';
  return raw;
}

/** A number typed in a number field, or null while it is not one. */
export function typedNumber(spec: InputSpec, raw: string): number | null {
  const n = Number(raw);
  if (raw.trim() === '' || !Number.isFinite(n)) return null;
  return isIntegralType(spec.type) ? Math.trunc(n) : n;
}

/** The `#rrggbb` a color picker shows for a value, dropping its alpha. */
export function toHex6(value: InputValue | undefined): string {
  if (typeof value === 'string' && /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(value)) {
    return value.slice(0, 7);
  }
  return '#000000';
}

/** A color the picker chose, keeping the alpha of the value it replaces. */
export function withPickedColor(current: InputValue | undefined, picked: string): string {
  if (typeof current === 'string' && /^#[0-9a-fA-F]{8}$/.test(current)) return picked + current.slice(7);
  return picked;
}

/** A time input's value (ms since the epoch) as a `datetime-local` value in UTC. */
export function timeToField(ms: InputValue | undefined): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '';
  const iso = new Date(ms).toISOString();
  return iso.endsWith(':00.000Z') ? iso.slice(0, 16) : iso.slice(0, 19);
}

/** A `datetime-local` value, read as UTC, in ms since the epoch; null while it is not a time. */
export function fieldToTime(value: string): number | null {
  if (!value) return null;
  const ms = Date.parse(`${value}Z`);
  return Number.isFinite(ms) ? ms : null;
}
