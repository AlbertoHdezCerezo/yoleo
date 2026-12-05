import { Directive, directive } from 'lit-html/directive.js'
import { isTemplateResult } from 'lit-html/directive-helpers.js'
import { ArgumentError } from '../errors.js'

// The render() arguments a typed slot's `.render(extra)` merges key by key;
// classes are merged as classes, actions joined, and the rest replaced.
const MERGED_BY_KEY = ['values', 'props', 'attributes', 'aria', 'data', 'slots']

/**
 * A filled slot typed to a component: that component rendered with the
 * caller's options, ready to place in a template as is, which also renders
 * it again with extra options on top. A slot completed in the template holds
 * part of the component's options: it is rendered, and validated, only when
 * the template renders it with the rest (`.render(extra)`). Placed as is, it
 * raises an ArgumentError.
 *
 * @typedef {(import('lit-html').TemplateResult | import('lit-html/directive.js').DirectiveResult) & { render: (extra?: import('./render_arguments.js').PassedRenderArguments) => import('lit-html').TemplateResult }} TypedSlot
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
 *   (for a slot completed in the template, when the template renders it)
 */
export function slotsFor (definition, passed) {
  return Object.fromEntries(definition.slots.map(slot => [slot.name, slotFor(definition, slot, passed[slot.name])]))
}

/**
 * @param {import('./definition.js').ComponentDefinition} definition the parent's, whose identifier only a slot
 *   completed in the template reads: a definition has none until it is registered
 * @param {import('./definition.js').SlotDeclaration} slot
 * @param {unknown} filled
 * @returns {unknown}
 */
function slotFor (definition, { name, many, component, completedInTemplate }, filled) {
  const part = value => {
    if (!component) return value
    return completedInTemplate ? slotCompletedInTemplate(definition.identifier, name, component, value) : typedSlot(component, value)
  }
  if (many) return (filled ?? []).map(part)
  return filled == null ? undefined : part(filled)
}

/**
 * Refuses a slot completed in the template where the template places it as
 * is: lit would validate it while writing the element, and the template has
 * to complete its options anyway.
 */
class SlotCompletedInTemplateDirective extends Directive {
  /**
   * @param {string} identifier the parent's
   * @param {string} name the slot's
   * @throws {ArgumentError} always
   */
  render (identifier, name) {
    throw new ArgumentError({
      message: `${identifier}: slot "${name}" is completed in the template: render it with .render(extra)`,
      component: identifier
    })
  }
}

const placedSlotCompletedInTemplate = directive(SlotCompletedInTemplateDirective)

/**
 * @param {{ render: (passed: object) => import('lit-html').TemplateResult }} component
 * @param {unknown} filled the component's options, or text or a template for its `default` slot
 * @returns {TypedSlot}
 */
function typedSlot (component, filled) {
  const options = optionsOf(filled)
  return withRender(component.render(options), component, options)
}

/**
 * @param {string} identifier the parent's
 * @param {string} name the slot's
 * @param {{ render: (passed: object) => import('lit-html').TemplateResult }} component
 * @param {unknown} filled part of the component's options, or text or a template for its `default` slot
 * @returns {TypedSlot} rendered only by `.render(extra)`, with the rest of the options
 */
function slotCompletedInTemplate (identifier, name, component, filled) {
  const options = optionsOf(filled)
  return withRender(placedSlotCompletedInTemplate(identifier, name), component, options)
}

/**
 * @param {unknown} filled a typed slot's options, or text or a template for its `default` slot
 * @returns {import('./render_arguments.js').PassedRenderArguments} the component's options
 */
function optionsOf (filled) {
  return typeof filled === 'string' || isTemplateResult(filled) ? { slots: { default: filled } } : filled
}

/**
 * @param {object} placed what the template places as is
 * @param {{ render: (passed: object) => import('lit-html').TemplateResult }} component
 * @param {import('./render_arguments.js').PassedRenderArguments} options the caller's
 * @returns {TypedSlot} lit's results are plain objects, so the slot is one, with a method of its own
 */
function withRender (placed, component, options) {
  return Object.defineProperty(placed, 'render', {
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
