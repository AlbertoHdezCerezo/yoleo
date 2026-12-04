import { isTemplateResult } from 'lit-html/directive-helpers.js'

// The render() arguments a typed slot's `.render(extra)` merges key by key;
// classes are merged as classes, actions joined, and the rest replaced.
const MERGED_BY_KEY = ['values', 'props', 'attributes', 'aria', 'data', 'slots']

/**
 * A filled slot typed to a component: that component rendered with the
 * caller's options, ready to place in a template as is, which also renders
 * it again with extra options on top.
 *
 * @typedef {import('lit-html').TemplateResult & { render: (extra?: import('./render_arguments.js').PassedRenderArguments) => import('lit-html').TemplateResult }} TypedSlot
 */

/**
 * The slots a template reads as `this.slots`, from what the caller passed:
 * every declared slot by name, so a template never has to check whether one
 * exists. An unfilled `rendersOne` is `undefined` and an unfilled
 * `rendersMany` is `[]`. An untyped slot is what the caller passed; a slot
 * typed to a component is a TypedSlot (one per part for `rendersMany`). For
 * a typed slot the caller passes that component's options, or, as a
 * shorthand, text or a template, which becomes its `default` slot.
 *
 * @example
 * // Button: this.rendersOne('default'); this.rendersOne('tooltip', { component: Tooltip })
 * const slots = slotsFor(Button.definition, { default: 'Download', tooltip: 'Up to 100 MB' })
 * slots.default                        // 'Download'
 * html`${slots.tooltip}`               // Tooltip.render({ slots: { default: 'Up to 100 MB' } })
 * slots.tooltip.render({ id: 'hint' }) // Tooltip.render({ id: 'hint', slots: { default: 'Up to 100 MB' } })
 *
 * @param {import('./definition.js').ComponentDefinition} definition
 * @param {Record<string, unknown>} passed the caller's `slots`
 * @returns {Record<string, unknown>}
 * @throws {import('../errors.js').ArgumentError} when a typed slot's options are not valid for its component
 */
export function slotsFor (definition, passed) {
  return Object.fromEntries(definition.slots.map(slot => [slot.name, slotFor(slot, passed[slot.name])]))
}

/**
 * @param {import('./definition.js').SlotDeclaration} slot
 * @param {unknown} filled
 * @returns {unknown}
 */
function slotFor ({ many, component }, filled) {
  const part = value => (component ? typedSlot(component, value) : value)
  if (many) return (filled ?? []).map(part)
  return filled == null ? undefined : part(filled)
}

/**
 * @param {{ render: (passed: object) => import('lit-html').TemplateResult }} component
 * @param {unknown} filled the component's options, or text or a template for its `default` slot
 * @returns {TypedSlot}
 */
function typedSlot (component, filled) {
  // lit's template results are plain objects, so the slot is one, placed as is, with a method of its own
  const options = typeof filled === 'string' || isTemplateResult(filled) ? { slots: { default: filled } } : filled
  return Object.defineProperty(component.render(options), 'render', {
    value: (extra = {}) => component.render(mergeOptions(options, extra))
  })
}

/**
 * The caller's options with the component's extra ones on top: classes
 * merged (the extra ones last), values, props, attributes, ARIA, data and
 * slots merged by key, each action's methods joined, and the rest replaced.
 *
 * @param {import('./render_arguments.js').PassedRenderArguments} options
 * @param {import('./render_arguments.js').PassedRenderArguments} extra
 * @returns {import('./render_arguments.js').PassedRenderArguments}
 */
function mergeOptions (options, extra) {
  const actionNames = [...new Set([...Object.keys(options.actions ?? {}), ...Object.keys(extra.actions ?? {})])]
  return {
    ...options,
    ...extra,
    classes: [options.classes, extra.classes],
    ...Object.fromEntries(MERGED_BY_KEY.map(key => [key, { ...options[key], ...extra[key] }])),
    actions: Object.fromEntries(actionNames.map(name => [name, [options.actions?.[name] ?? [], extra.actions?.[name] ?? []].flat()]))
  }
}
