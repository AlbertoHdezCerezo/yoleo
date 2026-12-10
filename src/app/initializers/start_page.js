import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as Components from '../components/index.js'
import { provideContext } from '../context/provided_context.js'
import { openDatabase } from '../models/database_schema.js'
import { extensionApi } from '../../lib/browser/index.js'
import { I18n } from '../../lib/i18n/index.js'
import { Logger, MemoryLogStore } from '../../lib/logging/index.js'
import { MessageClient } from '../../lib/messaging/index.js'
import { BaseModel } from '../../lib/models/index.js'
import { register } from '../../lib/ui_framework/registry.js'

/**
 * Starts one of YoLeo's pages, the popup, the side panel or the Manager:
 * its logger, which names the page only (SE-5) and keeps its logs in
 * memory, as the background does; the database its page managers read, the
 * one the background uses; its `MessageClient`, which the models publish
 * their events through (a notice's `NoticeCreated`) and which is provided
 * to the body as the application context before any component connects;
 * the page's language, which every template reads (the browser's when YoLeo
 * speaks it, else English, until the profile keeps one: PR-1); the
 * components; and the surface's layout. The layout opens on the
 * section the page's address names (`?section=…&item=…`, which the
 * Manager is opened at), read once; on New download without one, or when
 * it names a section the surface doesn't show.
 * See docs/design/pages.md.
 *
 * @example
 * // src/app/initializers/side_panel.js
 * startPage({ Layout: Components.Surfaces.SidePanel.Layout, sender: 'sidePanel' })
 *
 * @param {object} options
 * @param {typeof import('../components/surfaces/base_layout.js').BaseLayout} options.Layout the surface's layout
 * @param {import('../../lib/events/base_event.js').EventSender} options.sender the page, as its events' `sender`
 * @param {object} [options.browser] the browser's extension API, as `extensionApi()` returns it
 * @param {IDBFactory} [options.indexedDB] the browser's by default
 * @param {HTMLElement} [options.body] the page's body by default
 * @param {string} [options.address] the page's query string, `window.location.search` by default
 * @param {ReadonlyArray<string>} [options.languages] the user's languages, most preferred first, `navigator.languages`
 *   by default
 */
export const startPage = ({
  Layout,
  sender,
  browser = extensionApi(),
  indexedDB = globalThis.indexedDB,
  body = document.body,
  address = window.location.search,
  languages = navigator.languages
}) => {
  const logger = new Logger({ store: new MemoryLogStore(), context: { context: sender } })
  BaseModel.useDatabase(openDatabase({ indexedDB, logger }))
  const context = new MessageClient({ runtime: browser.runtime, sender, logger })
  BaseModel.usePublisher(context)
  provideContext(body, context)
  I18n.use(I18n.languageFor(languages))
  register(Application.start(), Components)

  const query = new URLSearchParams(address)
  const section = Layout.sections.includes(query.get('section')) ? query.get('section') : undefined
  render(Layout.render({
    values: { section, item: query.get('item') ?? '', version: browser.runtime.getManifest().version }
  }), body)
}
