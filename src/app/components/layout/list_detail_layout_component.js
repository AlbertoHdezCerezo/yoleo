import { BaseComponent, html } from '../../../lib/ui_framework/index.js'
import { BlankslateComponent } from '../../../lib/ui_framework/components/blankslate_component.js'

/** The BlankslateComponent size closest to the boards' placeholder (a 17px title, a 13px sentence). */
const PLACEHOLDER_SIZE = 'normal'

/**
 * The Manager's split under the section header: a 480px column on the left
 * with the section's list, and a pane on the right with what the view shows
 * for the chosen item (its details, an editor, a preview). While nothing is
 * chosen, the pane shows the placeholder, a Blankslate saying what to
 * select, centred both ways. Each side scrolls on its own, and the split
 * fills what is left of its parent's height (a column flex box, as
 * ManagerPage is).
 *
 * The two sides are plain containers: the landmarks belong to ManagerPage.
 * The layout never moves focus: when the view opens an item, focus stays on
 * the row the user acted on, and only the view moves it to the pane.
 *
 * The layout sets the placeholder's size itself, replacing any the caller
 * passes, so every section's placeholder looks the same.
 *
 * @example
 * Layout.ListDetailLayout.render({
 *   slots: {
 *     list: html`${searchFilterBar}${downloadsList}`,
 *     detail: this.openDownload ? downloadDetails : null,
 *     placeholder: {
 *       slots: {
 *         visual: { values: { name: 'list' } },
 *         heading: 'Select a download',
 *         description: 'Its details and log appear here.'
 *       }
 *     }
 *   }
 * })
 */
export class ListDetailLayoutComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:flex-1 tw:flex tw:min-h-0')

    this.rendersOne('list', { required: true })
    this.rendersOne('detail')
    this.rendersOne('placeholder', { component: BlankslateComponent, required: true })
  }

  static template () {
    const { list, detail, placeholder } = this.slots
    const column = this.htmlTag('div', { classes: 'tw:w-[480px] tw:shrink-0 tw:overflow-y-auto tw:border-r tw:border-line' })
    const pane = this.htmlTag('div', { classes: 'tw:flex-1 tw:min-w-0 tw:overflow-y-auto tw:px-10 tw:py-8' })
    // The placeholder gets a holder as tall as the pane, so it sits in the middle; a detail starts at the top.
    const placeholderHolder = this.htmlTag('div', { classes: 'tw:flex tw:min-h-full tw:flex-col tw:justify-center' })
    return html`${column.render(list.render())}${pane.render(detail.hasContent ? detail.render() : placeholderHolder.render(placeholder.render({ size: PLACEHOLDER_SIZE })))}`
  }
}
