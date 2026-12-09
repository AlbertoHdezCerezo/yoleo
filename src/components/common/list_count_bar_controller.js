import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { ButtonController } from './button_controller.js'
import { TextController } from './text_controller.js'

/**
 * The thin strip on top of every list, under its search: how many rows the
 * list shows ("5 downloads", or "2 of 5 downloads" while a search or a
 * filter is on) and, on a list that selects, a small invisible button at the
 * end that starts select mode. While `selecting`, the same button reads
 * Cancel and ends it.
 *
 * The view keeps the count and whether it is selecting: it words the count
 * in the user's language, and passes both labels on a list that selects, or
 * neither on one that only counts (Notices). It doesn't render the bar
 * while its list is loading or empty: the Blankslate says it then.
 *
 * The count is plain text, not a live region: the view already announces
 * what a search or a filter leaves. The button is rendered in place, so it
 * keeps the focus when Select becomes Cancel; its id, `${id}-button`, is
 * where SelectionPanel's `returnFocusId` sends the focus when select mode
 * ends.
 *
 * @example
 * // Downloads, popup, at rest
 * ListCountBar.render({
 *   id: 'downloads-count',
 *   selecting: this.selecting,
 *   values: { countLabel: t('downloads', { count: 5 }), selectLabel: 'Select', cancelLabel: 'Cancel' },
 *   actions: {
 *     select: this.boundMethodToChildComponent('startSelecting'),
 *     cancel: this.boundMethodToChildComponent('stopSelecting')
 *   }
 * })
 *
 * @example
 * // Notices: the count alone
 * ListCountBar.render({ values: { countLabel: '1 of 12 notices' } })
 */
export class ListCountBarController extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:h-9 tw:shrink-0 tw:px-8 tw:flex tw:items-center tw:gap-2 tw:border-b tw:border-line tw:font-ui tw:text-ink')
    // yes/no: the button reads cancelLabel and dispatches cancel, instead of selectLabel and select
    this.variants('selecting', { false: '', true: '' }, { default: false })

    this.value('countLabel', StimulusValueTypes.String, { default: '' })
    this.value('selectLabel', StimulusValueTypes.String, { default: '' })
    this.value('cancelLabel', StimulusValueTypes.String, { default: '' })

    this.actions({ select: 'yo-common--list-count-bar:select', cancel: 'yo-common--list-count-bar:cancel' })

    this.validates('countNeedsALabel', 'selectAndCancelLabelsGoTogether', 'selectingNeedsTheButton')
  }

  /**
   * The bar always says how many rows the list shows.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static countNeedsALabel ({ countLabel }) {
    return countLabel !== ''
  }

  /**
   * A list that selects can start select mode and end it, so it has both
   * words; a list that only counts has neither.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static selectAndCancelLabelsGoTogether ({ selectLabel, cancelLabel }) {
    return (selectLabel === '') === (cancelLabel === '')
  }

  /**
   * Select mode is ended from the bar's button, so a bar without it is
   * never selecting.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static selectingNeedsTheButton ({ selecting, selectLabel }) {
    return !selecting || selectLabel !== ''
  }

  /**
   * The count, muted, then, on a list that selects, Select or Cancel pushed
   * to the end.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const button = this.selectLabel
      ? ButtonController.render({
        id: `${this.id}-button`,
        variant: 'invisible',
        size: 'small',
        classes: 'tw:ml-auto',
        slots: { default: this.selecting ? this.cancelLabel : this.selectLabel },
        actions: { press: this.boundMethodToChildComponent(this.selecting ? 'requestCancel' : 'requestSelect') }
      })
      : nothing
    return html`
      ${TextController.render({ font: 'ui', size: 'mediumSmall', tone: 'muted', tabular: true, slots: { default: this.countLabel } })}
      ${button}`
  }

  /** The select action's own method, before the caller's: the view starts select mode. */
  select () {}

  /** The cancel action's own method, before the caller's: the view ends select mode. */
  cancel () {}

  /** Select was pressed. */
  requestSelect () {
    this.dispatch('select')
  }

  /** Cancel was pressed. */
  requestCancel () {
    this.dispatch('cancel')
  }
}
