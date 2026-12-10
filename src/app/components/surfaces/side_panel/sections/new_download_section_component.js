import { keyed } from 'lit-html/directives/keyed.js'
import { BlankslateComponent } from '../../../../../lib/ui_framework/components/blankslate_component.js'
import { BaseNewDownloadSection } from '../../../new_download/base_new_download_section.js'

/**
 * New download in the side panel: the open document is pinned above the
 * list, under where it came from, with Close; with nothing open, the
 * pinned block says what to do (Sx01, Sx02). See BaseNewDownloadSection.
 *
 * @example
 * Surfaces.SidePanel.Sections.NewDownloadSection.render({
 *   values: { cloudState: 'connected', item: '' },
 *   actions: { switchSection: this.boundMethodToChildComponent('switchSection') }
 * })
 */
export class NewDownloadSectionComponent extends BaseNewDownloadSection {
  static {
    this.actions({ switchSection: 'yo-surfaces--side-panel--sections--new-download-section:switch-section' })
  }

  static get surface () {
    return 'sidePanel'
  }

  static pinnedFor (view) {
    // Keyed by whether a document is open: the Blankslate and the document take the same place, and lit-html
    // would otherwise render one into the element of the other.
    if (!view.openUrl) {
      return {
        slots: {
          eyebrow: 'Preview',
          default: keyed(false, BlankslateComponent.render({
            size: 'narrow',
            slots: {
              visual: { values: { name: 'download' } },
              heading: 'Pick a document or paste a link',
              description: 'Its preview, name and folder appear here, ready to send.'
            }
          }))
        }
      }
    }
    return {
      slots: {
        eyebrow: BaseNewDownloadSection.sourceOf(view),
        close: { values: { label: 'Close the document' }, actions: { press: view.boundMethodToChildComponent('closeDocument') } },
        default: keyed(true, BaseNewDownloadSection.openDocumentFor(view))
      }
    }
  }
}
