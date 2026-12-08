import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { provideContext } from '../app/context/provided_context.js'
import { SectionAddress } from '../app/pages/section_address.js'
import { openDatabase } from '../background/database_schema.js'
import * as Components from '../components/index.js'
import AppLayout from '../components/layout/app_layout_controller.js'
import { extensionApi } from '../lib/browser/index.js'
import { Logger, MemoryLogStore } from '../lib/logging/index.js'
import { MessageClient } from '../lib/messaging/index.js'
import { BaseModel } from '../lib/model/index.js'
import { register } from '../lib/ui_framework/registry.js'
import { SECTION_COMPONENTS } from './sections.js'

/**
 * Starts one of YoLeo's pages, the popup, the side panel or the Manager:
 * its logger, which names the page only (SE-5) and keeps its logs in
 * memory, as the background does; the vault its page managers read, the
 * database the background uses; its application context, a
 * `MessageClient`, provided to the body before any component connects;
 * the components; and the app layout, on the section the page's address
 * names.
 * See docs/design/pages.md.
 *
 * @example
 * // src/side_panel/scripts.js
 * startPage({ surface: 'sidePanel', sender: 'sidePanel' })
 *
 * @param {object} options
 * @param {'popup' | 'sidePanel' | 'manager'} options.surface the AppLayout's surface
 * @param {import('../lib/events/base_event.js').EventSender} options.sender the page, as its events' `sender`
 * @param {object} [options.browser] the browser's extension API, as `extensionApi()` returns it
 * @param {IDBFactory} [options.indexedDB] the browser's by default
 * @param {HTMLElement} [options.body] the page's body by default
 */
export const startPage = ({
  surface,
  sender,
  browser = extensionApi(),
  indexedDB = globalThis.indexedDB,
  body = document.body
}) => {
  const logger = new Logger({ store: new MemoryLogStore(), context: { context: sender } })
  BaseModel.useDatabase(openDatabase({ indexedDB, logger }))
  provideContext(body, new MessageClient({ runtime: browser.runtime, sender, logger }))
  register(Application.start(), Components)
  const address = SectionAddress.current()
  render(AppLayout.render({
    surface,
    values: {
      section: address.sectionShownOn(surface),
      currentItemId: address.currentItemId,
      version: browser.runtime.getManifest().version
    },
    props: { sections: SECTION_COMPONENTS }
  }), body)
}
