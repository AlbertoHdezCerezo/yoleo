import { nothing } from 'lit-html'
import { isTemplateResult } from 'lit-html/directive-helpers.js'
import { Slot } from './slot.js'

// The render() arguments `render(extra)` merges key by key; classes are
// merged as classes, actions joined, and the rest replaced.
const MERGED_BY_KEY = ['values', 'props', 'attributes', 'aria', 'data', 'slots']

/**
 * A slot typed to a component: the caller passes that component's options,
 * or, as a shorthand, text or a template for its `default` slot. The
 * template renders the component with them, and may add options of its own
 * on top (`.render(extra)`), so the options are validated whole only then.
 *
 * @example
 * // Button: this.rendersOne('tooltip', { component: Tooltip }); the caller passes { tooltip: 'Up to 100 MB' }
 * this.slots.tooltip.render({ id: `${this.id}-tooltip` })
 * // Tooltip.render({ id: 'download-tooltip', slots: { default: 'Up to 100 MB' } })
 */
export class ComponentSlot extends Slot {
  /** @type {{ render: (passed: import('../render_arguments.js').PassedRenderArguments) => import('lit-html').TemplateResult }} */
  #component
  /** @type {import('../render_arguments.js').PassedRenderArguments | undefined} */
  #options

  /**
   * @param {{ render: (passed: import('../render_arguments.js').PassedRenderArguments) => import('lit-html').TemplateResult }} component
   * @param {unknown} content the component's options, text or a template for its `default` slot, or
   *   `undefined` when the caller passed nothing
   */
  constructor (component, content) {
    super(content)
    this.#component = component
    this.#options = typeof content === 'string' || isTemplateResult(content) ? { slots: { default: content } } : content
  }

  /**
   * The component rendered with the caller's options and the extra ones on
   * top: classes merged (the extra ones last), values, props, attributes,
   * ARIA, data and slots merged by key, each action's methods joined, and the
   * rest replaced.
   *
   * @param {import('../render_arguments.js').PassedRenderArguments} [extra]
   * @returns {import('lit-html').TemplateResult | typeof nothing} lit's `nothing` when empty
   * @throws {import('../../errors.js').ArgumentError} when the component refuses the options
   */
  render (extra = {}) {
    if (!this.hasContent) return nothing
    const options = this.#options
    const actionNames = [...new Set([...Object.keys(options.actions ?? {}), ...Object.keys(extra.actions ?? {})])]
    return this.#component.render({
      ...options,
      ...extra,
      classes: [options.classes, extra.classes],
      ...Object.fromEntries(MERGED_BY_KEY.map(key => [key, { ...options[key], ...extra[key] }])),
      actions: Object.fromEntries(actionNames.map(name => [name, [options.actions?.[name] ?? [], extra.actions?.[name] ?? []].flat()]))
    })
  }
}
