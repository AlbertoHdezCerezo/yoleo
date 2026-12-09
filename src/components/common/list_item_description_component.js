import { keyed } from 'lit-html/directives/keyed.js'
import { BaseComponent, html, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { IconComponent } from './icon_component.js'
import { TextComponent } from './text_component.js'

/** What takes the place of the middle folders a shortened path drops. */
const ELLIPSIS = '…'

/**
 * One line of secondary information: an optional icon in a 16px column, an
 * optional state word in the line's tone and at its size, then the text,
 * small, muted and with tabular figures, cut with … at the end unless it
 * wraps. A line with a state word may leave the text out: the word then
 * stands alone, with no " · " after it (a document's details, "On your
 * reMarkable").
 *
 * **Where it goes.** Under a ListItem's title, through its `descriptions`
 * slot, or on its own wherever a view draws the same line outside a row: a
 * download's details, the current download in the side panel, a finished
 * batch. A caller that stacks several lines puts them in a flex column with
 * the 6px gap ListItem uses (`tw:flex tw:flex-col tw:gap-1.5`), so the lines
 * look the same in a row and outside it. A line fills the width it is
 * given, and a path is shortened to that width.
 *
 * A line without an icon keeps the empty column, so it lines up with the
 * ones above (a failure reason under its state). A row whose lines never
 * have an icon turns the column off (`iconColumn: false`), so its text
 * lines up with the title instead (a document found on the page, "PDF ·
 * arxiv.org"). The tone colours the icon and the state word; the text stays
 * muted, and the word says what the colour shows. Every text comes from the
 * caller, formatted (CU-1).
 *
 * **Folder paths.** With `path`, the text is a folder path shortened in the
 * middle instead of at the end: whole folders after the first are dropped,
 * one at a time, until the rest fits, with … in their place
 * (`/YoLeo/…/Papers to read/2026`); the first and the last folder always
 * stay. The line measures itself when it connects, when the path changes
 * and whenever it is resized. Screen readers hear the whole path.
 *
 * @example
 * // in a ListItem's descriptions
 * { tone: 'danger', slots: { icon: { values: { name: 'no-access' } }, state: 'Failed', default: 'PDF · 4.8 MB · /YoLeo' } }
 * { wrap: true, slots: { default: 'The site asked for a sign-in, so the page could not be read.' } }
 * { path: true, slots: { icon: { values: { name: 'folder' } }, default: '/YoLeo/Papers to read/2026' } }
 * { iconColumn: false, slots: { default: 'PDF · arxiv.org' } }
 *
 * @example
 * // on its own, two lines stacked as in a row
 * html`<div class="tw:flex tw:flex-col tw:gap-1.5">
 *   ${ListItemDescription.render({ tone: 'success', slots: { icon: { values: { name: 'check' } }, state: 'On your reMarkable', default: 'PDF · 4.8 MB' } })}
 *   ${ListItemDescription.render({ path: true, slots: { icon: { values: { name: 'folder' } }, default: '/YoLeo/Papers to read/2026' } })}
 * </div>`
 */
export class ListItemDescriptionComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:grid tw:items-center tw:min-h-[18px]')
    // the 16px icon column before the text, kept empty on a line without an icon
    this.variants('iconColumn', {
      true: 'tw:grid-cols-[16px_minmax(0,1fr)] tw:gap-x-2.5',
      false: 'tw:grid-cols-[minmax(0,1fr)]'
    }, { default: true })
    // the colour of the icon cell, inherited from the line; the Texts inside set their own
    this.variants('tone', {
      muted: 'tw:text-ink-muted',
      ink: 'tw:text-ink',
      success: 'tw:text-success',
      attention: 'tw:text-attention',
      danger: 'tw:text-danger'
    }, { default: 'muted' })
    // yes/no: their look is the text's truncation, chosen by the template
    this.variants('wrap', { false: '', true: '' }, { default: false })
    this.variants('path', { false: '', true: '' }, { default: false })
    // set by the line itself: the path shortened to fit, empty while the whole path fits
    this.value('shortenedPath', StimulusValueTypes.String, { default: '' })
    this.target('shortenedPath')
    this.target('wholePath')
    this.rendersOne('icon', { component: IconComponent })
    this.rendersOne('state')
    // the text: left out of a line whose state word says it all
    this.rendersOne('default')
    this.validates('pathCannotWrap', 'wordsMustBeGiven', 'iconNeedsItsColumn')
  }

  /**
   * The icon is drawn in its column; a line without the column has nowhere
   * to put it.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static iconNeedsItsColumn ({ iconColumn, slots }) {
    return iconColumn || !slots.icon.hasContent
  }

  /**
   * A shortened path is cut in the middle; wrapping would never cut it.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static pathCannotWrap ({ path, wrap }) {
    return !(path && wrap)
  }

  /**
   * A line says something: its text, or its state word alone; a path line
   * always has its path.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static wordsMustBeGiven ({ slots, path }) {
    return slots.default.hasContent || (slots.state.hasContent && !path)
  }

  /**
   * The icon cell, drawn even without an icon so the text keeps the second
   * column, unless the column is off; then the text with the state word
   * before it.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const separator = !this.slots.default.hasContent ? nothing : ' · '
    const state = this.slots.state.hasContent
      ? html`${TextComponent.render({ size: 'small', tone: this.tone === 'ink' ? 'default' : this.tone, slots: { default: this.slots.state.render() } })}${separator}`
      : nothing
    return html`
      ${this.iconColumn ? html`<span class="tw:flex">${this.slots.icon.render()}</span>` : nothing}
      ${TextComponent.render({
        size: 'small',
        tone: 'muted',
        tabular: true,
        truncate: this.wrap ? 'none' : 'oneLine',
        slots: { default: html`${state}${this.path ? ListItemDescriptionComponent.pathFor(this) : this.slots.default.render()}` }
      })}`
  }

  /**
   * The path as it fits, hidden from screen readers, and the whole path for
   * them. Keyed by the path, so a new path is measured again from whole.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} line
   * @returns {import('lit-html/directive.js').DirectiveResult}
   */
  static pathFor (line) {
    const path = line.slots.default.render()
    const shortened = line.htmlTag('span', { aria: { hidden: true }, stimulus: [line.stimulus.target('shortenedPath')] })
    const whole = line.htmlTag('span', { classes: 'tw:sr-only', stimulus: [line.stimulus.target('wholePath')] })
    return keyed(path, html`${shortened.render(line.shortenedPath || path)}${whole.render(path)}`)
  }

  /** @type {ResizeObserver | undefined} tells it when its room changes */
  #resizes
  /** @type {number | undefined} the frame it measures its path on, after a change of room */
  #frame

  disconnect () {
    this.#resizes?.disconnect()
    this.#resizes = undefined
    window.cancelAnimationFrame(this.#frame)
  }

  // The path is measured from whole when it is placed (again for a new path), and after a change of room on the
  // next frame: shortening it changes the line, which an observer can't take in while it is still delivering.
  shortenedPathTargetConnected () {
    this.#resizes ??= new window.ResizeObserver(() => this.#shortenSoon())
    this.#resizes.observe(this.element)
    this.#shortenFromWhole()
  }

  /**
   * One step of the shortening: each new value renders the line, then this
   * drops one more folder while the path still overflows.
   */
  shortenedPathValueChanged () {
    if (!this.hasShortenedPathTarget || !this.#overflows) return
    const path = this.wholePathTarget.textContent
    const shortenings = shortenedPaths(path)
    const next = shortenings[shortenings.indexOf(this.shortenedPathValue || path) + 1]
    if (next) this.shortenedPathValue = next
  }

  #shortenSoon () {
    window.cancelAnimationFrame(this.#frame)
    this.#frame = window.requestAnimationFrame(() => this.#shortenFromWhole())
  }

  #shortenFromWhole () {
    if (this.shortenedPathValue === '') this.shortenedPathValueChanged()
    else this.shortenedPathValue = ''
  }

  /**
   * @returns {boolean} whether the shown path runs past the line's end: the span keeps its whole width, though the
   *   text clips it
   */
  get #overflows () {
    return this.shortenedPathTarget.getBoundingClientRect().right > this.element.getBoundingClientRect().right
  }
}

/**
 * Every shortening of a path, from the whole path to the first and last
 * folders alone: each drops one more folder after the first.
 *
 * @example
 * shortenedPaths('/YoLeo/Papers/2026/Spring')
 * // ['/YoLeo/Papers/2026/Spring', '/YoLeo/…/2026/Spring', '/YoLeo/…/Spring']
 *
 * @param {string} path
 * @returns {string[]}
 */
function shortenedPaths (path) {
  const root = path.startsWith('/') ? '/' : ''
  const folders = path.slice(root.length).split('/')
  const middle = folders.slice(1, -1)
  return [path, ...middle.map((_, dropped) => root + [folders[0], ELLIPSIS, ...middle.slice(dropped + 1), folders.at(-1)].join('/'))]
}
