import { BaseComponent, html, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { BlankslateComponent } from '../../../lib/ui_framework/components/blankslate_component.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { IconButtonComponent } from '../../../lib/ui_framework/components/icon_button_component.js'
import { MenuComponent } from '../../../lib/ui_framework/components/menu_component.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'
import { DownloadChecksComponent } from './download_checks_component.js'
import { DownloadFormComponent } from './download_form_component.js'

/** The slots of which the card's body shows exactly one. */
const BODIES = ['form', 'checks', 'emptyState']

/**
 * The raised look of YoLeo's floating surfaces, as Menu's list: a 360px
 * column that never changes width as the states change, and never wider
 * than the window less 8px on each side.
 */
const FRAME = 'tw:relative tw:flex tw:flex-col tw:box-border tw:m-0 tw:w-[360px] tw:max-w-[calc(100vw-16px)] ' +
  'tw:bg-surface tw:border tw:border-edge tw:shadow-hard'

/**
 * Every text style the card relies on, set on its own element, so a web
 * page's never reach it: the card may sit in a `nowrap` list item, under a
 * centred heading or in an italic quote.
 */
const OWN_TEXT_STYLES = 'tw:font-ui tw:text-sm tw:leading-5 tw:font-normal tw:text-ink tw:text-start tw:indent-0 ' +
  'tw:tracking-normal tw:normal-case tw:not-italic tw:whitespace-normal'

/** The 12px square turned 45° on the top edge, 24px from the start, pointing up at the mark. */
const ARROW = 'tw:absolute tw:-top-[7px] tw:start-6 tw:size-3 tw:rotate-45 ' +
  'tw:bg-surface tw:border-s tw:border-t tw:border-edge'

const HEADER = 'tw:flex tw:items-center tw:gap-2 tw:px-4 tw:py-2.5 tw:border-b tw:border-line'

const BODY = 'tw:flex tw:flex-col tw:gap-4 tw:p-4'

const MORE_ICON = { values: { name: 'more' } }
const CLOSE_ICON = { values: { name: 'x' } }

/**
 * The floating card YoLeo opens next to a link mark on a web page. Its
 * header reads "YoLeo · Send to reMarkable", with a More menu and a Close
 * button. Its body holds one of: the download flow (a DownloadForm in its
 * `widget` surface, from reading to the outcome); the checks alone, when
 * there is nothing to fill in, with an optional button under them; or an
 * empty state.
 *
 * It is drawn from options only: where it opens, which link it belongs to
 * and what each part says are the view's. It adds the menu's trigger (an
 * invisible small IconButton named by `menuLabel`, the list lined up at
 * the end), and sets the form's `widget` surface, the retry button's
 * default variant and full width, and the empty state's narrow size, each
 * replacing what the caller passes.
 *
 * It is a non-modal `dialog`, named by its header, that traps no focus.
 * Close, or Escape anywhere inside it, asks to close it (`close`); an open
 * menu, folder picker or label tooltip takes its own Escape first. Closing it and giving
 * focus back to its mark are the view's.
 *
 * It sets every text style it relies on, on its own element, and inherits
 * none of the page's. Its colours are YoLeo's tokens, so it needs YoLeo's
 * theme and stylesheet around it; putting them there is the view's.
 *
 * @example
 * // Wx05: ready
 * WidgetCard.render({
 *   values: { label: 'YoLeo', title: 'Send to reMarkable', menuLabel: 'More', closeLabel: 'Close' },
 *   slots: {
 *     menu: { slots: { groups: [
 *       { slots: { items: [
 *         { slots: { default: 'Hide marks on this site' }, actions: { select: this.boundMethodToChildComponent('hideMarksOnSite') } },
 *         { slots: { default: 'Hide marks everywhere' }, actions: { select: this.boundMethodToChildComponent('hideMarksEverywhere') } }
 *       ] } },
 *       { slots: { items: [{ slots: { default: 'Open YoLeo' }, actions: { select: this.boundMethodToChildComponent('openYoLeo') } }] } }
 *     ] } },
 *     form: { phase: 'ready', slots: { preview, name, folder, submit }, actions: { send: this.boundMethodToChildComponent('startDownload') } }
 *   },
 *   actions: { close: this.boundMethodToChildComponent('closeCard') }
 * })
 *
 * @example
 * // Wx17: the document couldn't be read
 * WidgetCard.render({
 *   values: { … },
 *   slots: {
 *     menu: { … },
 *     checks: { values: { label: 'Things to check' }, slots: { checks: [{ tone: 'danger', slots: { title: 'Couldn’t read the document', default: reason } }] } },
 *     retry: { slots: { default: 'Try again' }, actions: { press: this.boundMethodToChildComponent('readAgain') } }
 *   }
 * })
 *
 * @example
 * // Wx20: not set up yet
 * WidgetCard.render({
 *   values: { … },
 *   slots: {
 *     menu: { … },
 *     emptyState: { slots: { visual: { values: { name: 'download' } }, heading: 'Set up YoLeo first', description: '…', primaryAction: 'Set up YoLeo' } }
 *   }
 * })
 */
export class WidgetCardComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes(`${FRAME} ${OWN_TEXT_STYLES}`)
    this.attribute({ role: 'dialog' })
    this.aria({ labelledby: ({ id }) => `${id}-label ${id}-title` })

    this.value('label', StimulusValueTypes.String, { default: '' })
    this.value('title', StimulusValueTypes.String, { default: '' })
    this.value('menuLabel', StimulusValueTypes.String, { default: '' })
    this.value('closeLabel', StimulusValueTypes.String, { default: '' })

    // Menu options without the trigger: the card adds it
    this.rendersOne('menu', { component: MenuComponent, required: true })
    this.rendersOne('form', { component: DownloadFormComponent })
    this.rendersOne('checks', { component: DownloadChecksComponent })
    this.rendersOne('retry', { component: ButtonComponent })
    this.rendersOne('emptyState', { component: BlankslateComponent })

    // Escape reaches the card's element from anywhere inside it, the element itself included once the view focuses it.
    this.actions({ close: 'yo-new-download--widget-card:close', dismiss: 'keydown' })

    this.validates('mustHaveExactlyOneBody', 'retryNeedsChecks', 'labelMustBeGiven', 'titleMustBeGiven')
  }

  /**
   * The body shows the form, the checks or the empty state: one, never two.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static mustHaveExactlyOneBody ({ slots }) {
    return BODIES.filter(name => slots[name].hasContent).length === 1
  }

  /**
   * The button under the checks has no place without them.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static retryNeedsChecks ({ slots }) {
    return !slots.retry.hasContent || slots.checks.hasContent
  }

  /**
   * The wordmark names the card, with the title.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static labelMustBeGiven ({ label }) {
    return label !== ''
  }

  /**
   * The title names the card, with the wordmark.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static titleMustBeGiven ({ title }) {
    return title !== ''
  }

  /**
   * The arrow, the header with the wordmark, the title, More and Close,
   * then the body. The empty state sits without the body's padding, since
   * a narrow Blankslate brings its own.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    // rendered whatever the body, so render() validates the caller's menu (see "Slots" in docs/design/components.md)
    const menu = this.slots.menu.render({
      id: `${this.id}-menu`,
      values: { align: 'end' },
      slots: { iconButton: { variant: 'invisible', size: 'small', values: { label: this.menuLabel }, slots: { icon: MORE_ICON } } }
    })
    const { form, checks, retry, emptyState } = this.slots
    const body = emptyState.hasContent
      ? emptyState.render({ size: 'narrow' })
      : this.htmlTag('div', { classes: BODY }).render(form.hasContent
        ? form.render({ surface: 'widget' })
        : html`${checks.render()}${retry.render({ variant: 'default', block: true })}`)
    return html`
      ${this.htmlTag('span', { classes: ARROW, aria: { hidden: true } }).render()}
      ${this.htmlTag('div', { classes: HEADER }).render(html`
        ${TextComponent.render({ id: `${this.id}-label`, font: 'content', weight: 'semibold', size: 'mediumSmall', slots: { default: this.label } })}
        ${TextComponent.render({ id: `${this.id}-title`, font: 'ui', size: 'small', tone: 'muted', classes: 'tw:min-w-0', slots: { default: this.title } })}
        ${this.htmlTag('div', { classes: 'tw:ms-auto tw:flex tw:items-center tw:gap-1' }).render(html`
          ${menu}
          ${IconButtonComponent.render({
            id: `${this.id}-close`,
            variant: 'invisible',
            size: 'small',
            values: { label: this.closeLabel },
            slots: { icon: CLOSE_ICON },
            actions: { press: this.boundMethodToChildComponent('requestClose') }
          })}`)}`)}
      ${body}`
  }

  /** Close was pressed, or Escape inside the card: fires the card's own `close` event, which the `close` action listens to. */
  requestClose () {
    this.dispatch('close')
  }

  /** The close action's own method, before the caller's: nothing to do, the view closes the card. */
  close () {}

  /**
   * The dismiss action's own method: Escape inside the card asks to close
   * it. An open menu, folder picker or tooltip stops its own Escape first.
   *
   * @param {KeyboardEvent} event
   */
  dismiss (event) {
    if (event.key !== 'Escape') return
    event.preventDefault()
    this.requestClose()
  }
}
