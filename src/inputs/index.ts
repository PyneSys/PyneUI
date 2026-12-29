/**
 * The settings form of a script: its `input.*` values, a strategy's properties
 * and the style of its plots.
 *
 * @module inputs
 */
export { mountInputsForm, PROPERTY_KEYS, type InputsForm, type InputsFormOptions, type AutoSaveOptions } from './form';
export {
  INPUTS_PROTOCOL,
  type InputSpec,
  type InputValue,
  type InputsInMessage,
  type InputsOutMessage,
  type InputsPayload,
  type InputsTab,
  type PropertyState,
} from './messages';
export { changedStyle, type PlotStyle, type ScriptStyle, type StyleColor, type StylePlot } from '../chart/scriptStyle';
export { SOURCES, choicesOf, isReadOnly, typedValue } from './values';
