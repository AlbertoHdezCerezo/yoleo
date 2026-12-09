import { BaseComponent, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'

/** Counts above this show as `99+`, the sheet's cap. */
const CAP = 99

/**
 * A small square box with a number: how much is waiting (running downloads,
 * unread notices) or how many things a section holds. Always next to words
 * that say what it counts; where those words are an icon's name, `srText`
 * gives screen readers the words instead of the number.
 *
 * @example
 * Counter.render({ values: { count: sites.length } })
 * Counter.render({ variant: 'primary', size: 'small', values: { count: 4, srText: '4 running' } })
 */
export class CounterController extends BaseComponent {
  static {
    this.defaultTag('span', { allowed: ['span'] })
    this.classes('tw:inline-flex tw:items-center tw:justify-center tw:border ' +
      'tw:font-ui tw:leading-none tw:font-semibold tw:tabular-nums')
    this.variants('size', {
      small: 'tw:min-w-4 tw:h-4 tw:px-1 tw:text-[10px]',
      medium: 'tw:min-w-5 tw:h-5 tw:px-1.25 tw:text-xs'
    }, { default: 'medium' })
    this.variants('variant', {
      default: 'tw:bg-sunk tw:text-ink tw:border-line',
      primary: 'tw:bg-ink tw:text-on-ink tw:border-ink',
      danger: 'tw:bg-danger tw:text-danger-on tw:border-danger',
      // the look of the design stylesheet's yo-button-count on a primary button
      inverse: 'tw:bg-on-ink tw:text-ink tw:border-on-ink'
    }, { default: 'default' })
    this.value('count', StimulusValueTypes.Number)
    this.value('srText', StimulusValueTypes.String, { default: '' })

    this.validates('countMustBeGiven', 'countMustBeAWholeNumber')
  }

  /**
   * `values` is what the caller passed: `count` alone would read its default, 0.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static countMustBeGiven ({ values }) {
    return values.count !== undefined
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static countMustBeAWholeNumber ({ count }) {
    return Number.isInteger(count) && count >= 0
  }

  static template () {
    const shown = this.count > CAP ? `${CAP}+` : String(this.count)
    if (!this.srText) return html`${shown}`
    return html`<span aria-hidden="true">${shown}</span><span class="tw:sr-only">${this.srText}</span>`
  }
}
