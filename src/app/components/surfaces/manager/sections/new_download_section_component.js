import { html } from '../../../../../lib/ui_framework/index.js'
import { EyebrowComponent } from '../../../../../lib/ui_framework/components/eyebrow_component.js'
import { ListDetailLayoutComponent } from '../../../layout/list_detail_layout_component.js'
import { BaseNewDownloadSection } from '../../../new_download/base_new_download_section.js'

/** Why the page list has no tab to read: the Manager was opened on its own. */
const NO_PAGE = 'noPage'

/**
 * New download in the Manager: the link field and the page's documents on
 * the left, the open document beside them, larger and with the file and
 * author (Mx01–Mx04). The page is the tab the Manager was opened from.
 * See BaseNewDownloadSection.
 *
 * @example
 * Surfaces.Manager.Sections.NewDownloadSection.render({
 *   values: { cloudState: 'connected', item: '' },
 *   actions: { switchSection: this.boundMethodToChildComponent('switchSection') }
 * })
 */
export class NewDownloadSectionComponent extends BaseNewDownloadSection {
  static {
    this.actions({ switchSection: 'yo-surfaces--manager--sections--new-download-section:switch-section' })
  }

  static get surface () {
    return 'manager'
  }

  static get previewSize () {
    return 'large'
  }

  static get showsFileAndAuthor () {
    return true
  }

  static contentFor (view, list) {
    return ListDetailLayoutComponent.render({
      slots: {
        list,
        detail: view.openUrl ? NewDownloadSectionComponent.detailFor(view) : null,
        placeholder: {
          slots: {
            visual: { values: { name: 'download' } },
            heading: 'Pick a document or paste a link',
            description: 'Its preview, name and folder appear here, ready to send to your reMarkable.'
          }
        }
      }
    })
  }

  static pageListWordsFor (view) {
    return view.pageReason === NO_PAGE
      ? { title: 'On a page', caption: '' }
      : { title: 'On this page', caption: 'The tab you came from' }
  }

  /**
   * The pane beside the list: where the document came from, then the document.
   *
   * @param {import('../../../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} view
   * @returns {import('lit-html').TemplateResult}
   */
  static detailFor (view) {
    return view.htmlTag('div', { classes: 'tw:flex tw:min-w-0 tw:flex-col tw:gap-7' }).render(html`
      ${EyebrowComponent.render({ slots: { default: BaseNewDownloadSection.sourceOf(view) } })}
      ${BaseNewDownloadSection.openDocumentFor(view)}`)
  }
}
