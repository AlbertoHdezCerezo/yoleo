import { BaseNewDownloadSection } from '../../../new_download/base_new_download_section.js'

/**
 * New download in the popup: a document opens in place, in its row or
 * under the field, and picking the open row again folds it (Fn02, Fn04).
 * See BaseNewDownloadSection.
 *
 * @example
 * Surfaces.Popup.Sections.NewDownloadSection.render({
 *   values: { cloudState: 'connected', item: '' },
 *   actions: { switchSection: this.boundMethodToChildComponent('switchSection') }
 * })
 */
export class NewDownloadSectionComponent extends BaseNewDownloadSection {
  static {
    this.actions({ switchSection: 'yo-surfaces--popup--sections--new-download-section:switch-section' })
  }

  static get surface () {
    return 'popup'
  }

  static get opensInPlace () {
    return true
  }
}
