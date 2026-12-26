/**
 * The inputs form of a script: its `input.*` values and a strategy's properties.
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
export { SOURCES, choicesOf, isReadOnly, typedValue } from './values';
