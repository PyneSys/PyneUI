/**
 * The message contract between the inputs form and its host. PyneIDE fills the
 * payload from the script's `.toml` through PyneCore; a web host fills it from a
 * compiled module's settings table (`inspect`).
 */

import type { ScriptStyle, StylePlot } from '../chart/scriptStyle';

/** Version of this contract, posted with `ready`. */
export const INPUTS_PROTOCOL = 2;

/** One `input.*` of a script. */
export interface InputSpec {
  /** The `main()` parameter name: the key of the input's value */
  name: string;
  id: string | null;
  /** int, float, bool, string, color, source, enum, time, price, timeframe, symbol, session, text_area */
  type: string;
  title: string | null;
  /** Null when the default is computed when the run starts (`timestamp(...)`) */
  defval: InputValue | null;
  minval: number | null;
  maxval: number | null;
  step: number | null;
  /** The allowed values; for an enum its members' values */
  options: InputValue[] | null;
  group: string | null;
  inline: string | null;
  tooltip: string | null;
  /** The input names a plot, so its value is fixed at the default */
  fixed?: boolean;
  /** The fields above that could not be resolved when the script was compiled */
  unresolved?: string[];
}

export type InputValue = string | number | boolean;

/** A strategy property: the script's own value and the value the run uses. */
export interface PropertyState {
  default: InputValue | null;
  value: InputValue | null;
}

export type InputsTab = 'inputs' | 'properties' | 'style';

export interface InputsPayload {
  /** The script's name, shown as the form's title */
  script: string;
  scriptType?: string;
  inputs: InputSpec[];
  /** The values that differ from the defaults, or all of them */
  values: Record<string, InputValue>;
  /** Strategies only */
  properties?: Record<string, PropertyState> | null;
  /** The Style tab: what the chart reported of the script's plots (`styleTargets`)
   * and the style the host keeps. Without it the form has no such tab. */
  style?: { plots: StylePlot[]; value: ScriptStyle } | null;
  tab?: InputsTab;
  warning?: string | null;
}

/** What the host sends to the form. */
export type InputsInMessage =
  | { type: 'data'; payload: InputsPayload }
  | { type: 'showTab'; tab: InputsTab }
  /** The host took the values; a note says what is left to do before they show */
  | { type: 'saved'; note?: string }
  | { type: 'error'; message: string };

/** What the form sends to its host. */
export type InputsOutMessage =
  | { type: 'ready'; protocol: number }
  /** `style` holds only what differs from the script's own; it needs no new run */
  | {
      type: 'save';
      values: Record<string, InputValue>;
      properties?: Record<string, InputValue>;
      style?: ScriptStyle;
    };
