import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { ButtonController } from './button_controller.js'
import { LabelController } from './label_controller.js'
import { MenuController } from './menu_controller.js'
import { TextInputController } from './text_input_controller.js'

/**
 * The strip above a list: a search field, a Filter button that opens the
 * Filter menu, with a count of the filters on, and, while filters are on,
 * a row of removable tokens, one per filter, with "Clear filters" after
 * them. Configurations uses it with the search alone.
 *
 * The view keeps the query and the filters: `search` runs on each change
 * of the search field (read `event.target.value`), a token's `remove` and
 * the bar's `clear` run the view's methods, which render the bar again with
 * the new `tokens`, in the same order. The Filter menu is a Menu: the view passes its groups,
 * and the bar adds its trigger, a small Button with the `filter` icon,
 * `filterLabel` and the number of tokens.
 *
 * Focus stays in the bar: removing a token moves it to the next token, or
 * the previous one when it was the last, or the Filter button when none is
 * left; "Clear filters" moves it to the Filter button (the search field in
 * a bar without a menu). Results are
 * announced by the view, not here.
 *
 * @example
 * // Downloads, popup (Dp07)
 * SearchFilterBar.render({
 *   values: { searchLabel: 'Search downloads', query: this.query, filterLabel: 'Filter', clearLabel: 'Clear filters' },
 *   slots: {
 *     menu: { slots: { groups: [stateGroup, whenGroup, folderGroup] } },
 *     tokens: [{
 *       slots: { default: 'Failed' },
 *       values: { removeLabel: 'Remove filter Failed' },
 *       actions: { remove: this.boundMethodToChildComponent('removeFailedFilter') }
 *     }]
 *   },
 *   actions: {
 *     search: this.boundMethodToChildComponent('searchChanged'),
 *     clear: this.boundMethodToChildComponent('clearFilters')
 *   }
 * })
 */
export class SearchFilterBarController extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:px-8 tw:py-4 tw:border-b tw:border-line tw:font-ui tw:text-ink')

    this.value('searchLabel', StimulusValueTypes.String, { default: '' })
    this.value('query', StimulusValueTypes.String, { default: '' })
    this.value('filterLabel', StimulusValueTypes.String, { default: '' })
    this.value('clearLabel', StimulusValueTypes.String, { default: '' })

    // Menu options without the trigger: the bar adds it
    this.rendersOne('menu', { component: MenuController, completedInTemplate: true })
    // Label options without the size: the bar makes them small
    this.rendersMany('tokens', { component: LabelController })

    this.target('tokens')
    // the search field is the bar's only input: the menu's items are buttons
    this.actions({ search: 'input', clear: 'yo-common--search-filter-bar:clear' })

    this.validates('searchNeedsALabel', 'filterNeedsALabel', 'tokensNeedAClearLabel')
  }

  /**
   * The search field is named, and shows its placeholder, by `searchLabel`.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static searchNeedsALabel ({ searchLabel }) {
    return searchLabel !== ''
  }

  /**
   * The Filter button shows `filterLabel` next to its icon.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static filterNeedsALabel ({ filterLabel, slots }) {
    return !slots.menu || filterLabel !== ''
  }

  /**
   * "Clear filters" follows the tokens, in the caller's words.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static tokensNeedAClearLabel ({ clearLabel, slots }) {
    return slots.tokens.length === 0 || clearLabel !== ''
  }

  /**
   * The search field filling the row, with the Filter menu after it; under
   * them, while filters are on, the tokens and "Clear filters".
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const { menu, tokens } = this.slots
    const search = TextInputController.render({
      size: 'small',
      values: { type: 'search', label: this.searchLabel, placeholder: this.searchLabel, value: this.query },
      slots: { leadingVisual: { values: { name: 'search' } } },
      classes: 'tw:flex-1'
    })
    return html`
      <div class="tw:flex tw:gap-2">
        ${search}
        ${menu?.render({
          // Menu names its trigger `${id}-trigger`
          id: `${this.id}-filter`,
          values: { align: 'end' },
          slots: {
            button: {
              size: 'small',
              values: { count: tokens.length },
              slots: { default: this.filterLabel, leadingVisual: { values: { name: 'filter' } } }
            }
          }
        }) ?? nothing}
      </div>
      ${tokens.length > 0 ? SearchFilterBarController.tokensRowFor(this) : nothing}`
  }

  /**
   * The tokens in a list, then "Clear filters". The tokens are placed by
   * position, not keyed with repeat(): a typed slot doesn't expose its
   * options. Removing one then keeps the element that had focus, which
   * shows the next token (see #keepFocus).
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} bar
   * @returns {import('lit-html').TemplateResult}
   */
  static tokensRowFor (bar) {
    const list = bar.htmlTag('ul', {
      classes: 'tw:m-0 tw:p-0 tw:list-none tw:flex tw:flex-wrap tw:items-center tw:gap-2',
      stimulus: [
        bar.stimulus.target('tokens'),
        // on the way down, before the view's method renders the bar without the token
        bar.stimulus.action('yo-common--label:remove', 'keepFocus', { options: ['capture'] })
      ]
    })
    return html`
      <div class="tw:flex tw:flex-wrap tw:items-center tw:gap-2 tw:pt-3">
        ${list.render(bar.slots.tokens.map(token => html`<li>${token.render({ size: 'small' })}</li>`))}
        ${ButtonController.render({
          variant: 'invisible',
          size: 'small',
          slots: { default: bar.clearLabel },
          actions: { press: bar.boundMethodToChildComponent('requestClear') }
        })}
      </div>`
  }

  /** The search action's own method, before the caller's: the view keeps the query. */
  search () {}

  /** The clear action's own method, before the caller's: the view removes the filters. */
  clear () {}

  /**
   * "Clear filters" was pressed. Focus goes to the Filter button first, since
   * the button pressed goes with the tokens.
   */
  requestClear () {
    this.#focusOutsideTheTokens()
    this.dispatch('clear')
  }

  /**
   * A token is being removed, and its remove button, when it has focus,
   * will go. Focus is moved before the view renders the bar again, by
   * position: the next token takes the removed one's element, so focus stays
   * where it is; removing the last token focuses the one before it, and
   * removing the only one focuses the Filter button. Focus elsewhere (a
   * click that doesn't focus the button, as in Firefox on macOS) stays put.
   *
   * @param {CustomEvent} event the token's remove event
   */
  keepFocus (event) {
    if (!event.target.contains(document.activeElement)) return
    const items = [...this.tokensTarget.children]
    const index = items.indexOf(event.target.closest('li'))
    if (index < items.length - 1) return
    if (index > 0) items[index - 1].querySelector('button')?.focus()
    else this.#focusOutsideTheTokens()
  }

  /** Focuses the Filter button, or the search field in a bar without a menu. */
  #focusOutsideTheTokens () {
    const filterButton = this.element.querySelector(`[id="${this.element.id}-filter-trigger"]`)
    ;(filterButton ?? this.element.querySelector('input')).focus()
  }
}
