import { html, StimulusValueTypes } from '../src/lib/ui_framework/index.js'
import { section, showcase } from './showcase.js'

/** The Storybook control for a value of each type. */
const CONTROLS = new Map([
  [StimulusValueTypes.String, 'text'],
  [StimulusValueTypes.Number, 'number'],
  [StimulusValueTypes.Boolean, 'boolean'],
  [StimulusValueTypes.Array, 'object'],
  [StimulusValueTypes.Object, 'object']
])

/**
 * The control of one variant: its keys as radio buttons, or a switch for a
 * yes/no variant.
 *
 * @param {import('../src/lib/ui_framework/component/variant_definition.js').VariantDefinition} variant
 * @returns {object} the variant's Storybook argType
 */
const variantControl = ({ type, allowed }) => type === StimulusValueTypes.Boolean
  ? { control: 'boolean', table: { category: 'Variants' } }
  : { control: 'inline-radio', options: allowed, table: { category: 'Variants' } }

/**
 * The control of one value: a select when it is limited to some values,
 * otherwise the control of its type.
 *
 * @param {import('../src/lib/ui_framework/component/definition.js').ValueDeclaration} value
 * @returns {object} the value's Storybook argType
 */
const valueControl = ({ type, allowed }) => allowed
  ? { control: 'select', options: allowed, table: { category: 'Values' } }
  : { control: CONTROLS.get(type), table: { category: 'Values' } }

/**
 * The inferred controls with each override merged into its own, so an
 * override keeps the inferred category.
 *
 * @param {Record<string, object>} inferred
 * @param {Record<string, object>} overrides
 * @returns {Record<string, object>}
 */
const overridden = (inferred, overrides) => ({
  ...inferred,
  ...Object.fromEntries(Object.entries(overrides).map(([name, argType]) => [name, { ...inferred[name], ...argType }]))
})

/**
 * A Playground story: a control for every variant and value the component
 * declares, starting from their defaults, and the component rendered with
 * whatever the controls say. Everything is read from the component's
 * definition, so a new variant or value gets its control without touching
 * the story.
 *
 * When the component may render as more than one tag, the tag gets a
 * control too. Other render arguments (slots, classes, an id) go in `args`
 * as they are passed to render(): `args: { slots: { default: 'Download' } }`
 * shows the slot as an object control. `argTypes` overrides the control of
 * one argument, for a value whose choices a validation rule limits rather
 * than `in` (an icon's name); what it leaves out, such as the category, is
 * kept.
 *
 * @example
 * export const Playground = playground(Counter, { args: { count: 4 } })
 * export const Playground = playground(Icon, { argTypes: { name: { control: 'select', options: ICON_NAMES } } })
 *
 * @param {typeof import('../src/lib/ui_framework/component/base_component.js').BaseComponent} Component
 * @param {object} [options]
 * @param {Record<string, unknown>} [options.args] starting values that differ from the defaults, and other render arguments
 * @param {Record<string, object>} [options.argTypes] overrides merged into the inferred controls, by argument name
 * @param {(component: unknown, args: Record<string, unknown>) => unknown} [options.frame] where the component is shown,
 *   when it needs a surface of its own (a count on an ink button)
 * @returns {{ args: Record<string, unknown>, argTypes: Record<string, object>, render: (args: Record<string, unknown>) => HTMLDivElement }}
 */
export const playground = (Component, { args = {}, argTypes = {}, frame = component => component } = {}) => {
  const { tag, variants, values } = Component.definition
  const variantNames = variants.map(({ name }) => name)
  const valueNames = values.map(({ name }) => name)
  const tags = tag.allowed?.length > 1 ? tag.allowed : []

  return {
    args: {
      ...(tags.length > 0 && { tag: tag.name }),
      ...Object.fromEntries([...variants, ...values].map(({ name, default: value }) => [name, value])),
      ...args
    },
    argTypes: overridden({
      ...(tags.length > 0 && { tag: { control: 'inline-radio', options: tags, table: { category: 'Element' } } }),
      ...Object.fromEntries([
        ...variants.map(variant => [variant.name, variantControl(variant)]),
        ...values.map(value => [value.name, valueControl(value)])
      ])
    }, argTypes),
    render: (storyArgs) => {
      const pick = names => Object.fromEntries(Object.entries(storyArgs).filter(([name]) => names.includes(name)))
      const rest = Object.fromEntries(Object.entries(storyArgs).filter(([name]) => ![...variantNames, ...valueNames].includes(name)))
      const component = Component.render({ ...rest, ...pick(variantNames), values: pick(valueNames) })
      // In a row, so the component keeps its own width instead of the section's.
      return showcase(section({
        title: 'Playground',
        description: 'Try every variant and value from the Controls panel.'
      }, html`<div class="tw:flex tw:flex-wrap tw:items-center">${frame(component, storyArgs)}</div>`))
    }
  }
}
