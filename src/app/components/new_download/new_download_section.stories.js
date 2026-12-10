import { html } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { DownloadsAnswers } from '../../context/mock/downloads_answers.js'
import { MockFixtures, SampleLinks } from '../../context/mock/mock_fixtures.js'
import { StartDownload } from '../../events/downloads/start_download.js'
import { ConnectivityCheckManager } from '../../managers/cloud/connectivity_check_manager.js'
import { ListManager } from '../../managers/folders/list_manager.js'
import { ScanManager } from '../../managers/pages/scan_manager.js'
import { NoPageError } from '../../managers/pages/errors.js'
import { PageUnreadableError } from '../../../lib/browser/index.js'
import { DocumentLink } from '../../../lib/link_scraper/document_link.js'
import { BaseApi } from '../../../lib/remarkable_cloud/base_api/base_api.js'
import { FolderTree } from '../../../lib/remarkable_cloud/base_api/folder_tree.js'
import { appearances, column, example, section, showcase } from '../../../../.storybook/showcase.js'
import { playground } from '../../../../.storybook/playground.js'
import { LayoutComponent as ManagerLayout } from '../surfaces/manager/layout_component.js'
import { NewDownloadSectionComponent as ManagerSection } from '../surfaces/manager/sections/new_download_section_component.js'
import { LayoutComponent as PopupLayout } from '../surfaces/popup/layout_component.js'
import { NewDownloadSectionComponent as PopupSection } from '../surfaces/popup/sections/new_download_section_component.js'
import { LayoutComponent as SidePanelLayout } from '../surfaces/side_panel/layout_component.js'
import { NewDownloadSectionComponent as SidePanelSection } from '../surfaces/side_panel/sections/new_download_section_component.js'

// The three surfaces' New download sections share BaseNewDownloadSection, and their stories are kept together here.
export default {
  title: 'NewDownload/NewDownloadSection',
  parameters: { layout: 'fullscreen' }
}

/** Each surface's New download section, and its layout. */
const SECTIONS = { popup: PopupSection, sidePanel: SidePanelSection, manager: ManagerSection }
const LAYOUTS = { popup: PopupLayout, sidePanel: SidePanelLayout, manager: ManagerLayout }

// A section fills the frame's main: these boxes stand in for it, at the popup's, the side panel's and the Manager's
// content sizes, never wider than the canvas. The pages, frame included, are the popup's 480×600, a side panel 400px
// wide and a Manager tab.
const SIZES = {
  popup: 'tw:w-[min(400px,calc(100vw-3rem))] tw:h-[560px]',
  sidePanel: 'tw:w-[min(330px,calc(100vw-3rem))] tw:h-[860px]',
  manager: 'tw:w-[min(1120px,calc(100vw-3rem))] tw:h-[720px]'
}
const PAGE_SIZES = {
  popup: 'tw:w-[480px] tw:h-[600px]',
  sidePanel: 'tw:w-[400px] tw:h-[900px]',
  manager: 'tw:w-[1280px] tw:h-[860px]'
}

// Several sections on one canvas repeat what is once per page in the extension: a main, and the pinned block's name.
const SEVERAL_VIEWS = {
  a11y: { config: { rules: [{ id: 'landmark-no-duplicate-main', enabled: false }, { id: 'landmark-unique', enabled: false }] } }
}

/**
 * The section on a surface, in a box the size of the frame's main, as its layout places it.
 *
 * @param {string} surface
 * @param {object} [options]
 * @param {object} [options.values] the section's values
 * @returns {import('lit-html').TemplateResult}
 */
const view = (surface, { values = {} } = {}) => html`
  <div class="${SIZES[surface]} tw:max-w-full tw:flex tw:flex-col tw:bg-page tw:text-ink tw:border tw:border-line">
    ${SECTIONS[surface].render({ values })}
  </div>`

/**
 * The section in the page's layout, frame included, at the page's size: how the extension shows it.
 *
 * @param {string} surface
 * @returns {import('lit-html').TemplateResult}
 */
const page = surface => html`
  <div class="tw:w-fit tw:max-w-full tw:overflow-auto tw:border tw:border-line">
    <div class=${PAGE_SIZES[surface]}>
      ${LAYOUTS[surface].render({ values: { section: 'new-download', version: '1.0.0' } })}
    </div>
  </div>`

// --- The mock ------------------------------------------------------------------

const SAMPLE = MockFixtures.sample()
const PREVIEWS = SAMPLE.previews

/** The page's links, as the view keeps them once `Pages.Scan` found them. */
const PAGE_LINKS = SAMPLE.pageLinks.map(link => link.toObject())

/**
 * @param {string|null} parentId
 * @returns {object[]} the folders `Folders.List` gives for the parent, as the view keeps them
 */
const levelOf = parentId => new FolderTree(SAMPLE.folders).childrenOf(parentId).map(({ id, name, path, hasChildren }) => ({ id, name, path, hasChildren }))

/**
 * The view's values with a document open, as they are once its preview came: its name, its folder and the top level
 * of the folders listed. While it reads, the preview hasn't come yet.
 *
 * @param {string} url a link the fixtures hold a preview of
 * @param {object} [options]
 * @param {string} [options.from] `page` for a row, `field` for a pasted link
 * @param {string} [options.phase]
 * @returns {object}
 */
const opened = (url, { from = 'page', phase = 'ready', ...values } = {}) => {
  const preview = PREVIEWS[url]
  const read = phase === 'reading'
    ? {}
    : { preview, name: preview.name, folderPath: preview.folderPath, foldersStatus: 'listed', folderLevels: { '': levelOf(null) } }
  return { pageStatus: 'found', pageLinks: PAGE_LINKS, openUrl: url, openFrom: from, link: from === 'field' ? url : '', phase, ...read, ...values }
}

/** The download `Downloads.Start` started, and its attempt, waiting in the queue: what `DownloadStarted` carries. */
const queued = SAMPLE.downloads.find(({ download }) => download.state === 'queued')
const STARTED = { download: queued.download.toObject(), attempt: queued.attempts.at(-1).toObject() }

/**
 * What the page managers do in Storybook: the sample page's links, the sample folders and a connected cloud.
 */
const calling = ({ scan = () => SAMPLE.pageLinks, listFolders } = {}) => () => new Map([
  [ScanManager, async () => scan()],
  [ListManager, async ({ parentId = null } = {}) => listFolders?.() ?? new FolderTree(SAMPLE.folders).childrenOf(parentId)],
  [ConnectivityCheckManager, async () => 'connected']
])

/**
 * The context answers the Downloads managers from the sample previews and the story's vault.
 *
 * @param {import('../../context/mock/mock_application_context.js').MockApplicationContext} context
 */
const answering = context => new DownloadsAnswers({ context, previews: PREVIEWS }).register()

/**
 * @param {object} [options]
 * @param {string} [options.sender] the page the view runs in
 * @param {(fixtures: MockFixtures) => void} [options.seed] changes the fixtures
 * @param {() => DocumentLink[]} [options.scan] what `Pages.Scan` gives, or throws
 * @param {() => never} [options.listFolders] throws in place of listing the folders
 * @param {(context: object) => void} [options.setUp] the context's answers
 * @returns {object} the story's `parameters.applicationContext`
 */
const mock = ({ sender = 'popup', seed, scan, listFolders, setUp = answering } = {}) => ({
  sender,
  seed,
  calls: calling({ scan, listFolders }),
  setUp
})

/**
 * One state on the popup.
 *
 * @param {string} title
 * @param {string} description
 * @param {object} [values] the view's values
 * @returns {import('lit-html').TemplateResult}
 */
const popup = (title, description, values = {}) => showcase(section({ title, description }, view('popup', { values })))

/**
 * One state on the popup and the Manager.
 *
 * @param {string} title
 * @param {string} description
 * @param {object} [values] the view's values
 * @returns {import('lit-html').TemplateResult}
 */
const state = (title, description, values = {}) => showcase(section({ title, description }, column(
  example('Popup', view('popup', { values })),
  example('Manager', view('manager', { values }))
)))

// --- Overview and Playground -----------------------------------------------------

export const Overview = {
  parameters: { ...SEVERAL_VIEWS, applicationContext: mock() },
  render: () => showcase(section({
    title: 'New download',
    description: 'Where most downloads start, in the page’s layout on the popup, the side panel and the Manager (Fn01, ' +
      'Sx01, Mx01): the link field, then the documents YoLeo found on the reader’s page. Every state comes from the ' +
      'mock: the page’s links from Pages.Scan, the previews and the downloads from the Downloads managers.'
  }, appearances(() => column(
    example('Popup', page('popup')),
    example('Side panel', page('sidePanel')),
    example('Manager', page('manager'))
  ))))
}

// The section's own state (the page, the open document, the folders, the download) is left to it: only the layout's
// values have controls.
const OWN_STATE = [
  'pageStatus', 'pageReason', 'pageLinks', 'link', 'linkInvalid', 'openUrl', 'openFrom', 'phase', 'preview', 'name',
  'folderPath', 'folderForSite', 'folderAsDefault', 'startFailed', 'folderLevels', 'foldersStatus', 'download', 'attempt'
]
// the popup's section: each surface's has the same values
const PLAYGROUND = playground(PopupSection, {
  argTypes: Object.fromEntries(OWN_STATE.map(name => [name, { table: { disable: true } }])),
  frame: (component) => html`
    <div class="${SIZES.popup} tw:max-w-full tw:flex tw:flex-col tw:bg-page tw:text-ink tw:border tw:border-line">${component}</div>`
})

export const Playground = {
  ...PLAYGROUND,
  parameters: { applicationContext: mock() }
}

// --- The popup -------------------------------------------------------------------

export const Start = {
  parameters: { applicationContext: mock() },
  render: () => popup('Start', 'Nothing open: the link field, then the page’s documents (Fn01). A row, or a link pasted in the field, opens it.')
}

export const ARowOpen = {
  name: 'A row open',
  parameters: { applicationContext: mock() },
  render: () => popup('A row open', 'A page document opens in place, its form in the row: the proposed name and folder (Fn02).', opened(SampleLinks.PAPER))
}

export const Reading = {
  parameters: { applicationContext: mock() },
  render: () => popup('Reading', 'A pasted link, while Downloads.Preview reads it: the section is raised and the page’s list folds (Fn03).', opened(SampleLinks.PAPER, { from: 'field', phase: 'reading' }))
}

export const PastedAndReady = {
  name: 'Pasted, ready',
  parameters: { applicationContext: mock() },
  render: () => popup('Pasted, ready', 'A pasted link, read: its form in the raised section, the page’s list folded under it (Fn04).', opened(SampleLinks.PAPER, { from: 'field' }))
}

export const Starting = {
  parameters: { applicationContext: mock() },
  render: () => popup('Starting', 'Downloads.Start is on its way: the button is busy (Fn05).', opened(SampleLinks.PAPER, { phase: 'starting' }))
}

export const Started = {
  parameters: { applicationContext: mock() },
  render: () => popup('Started', 'The download is queued: the outcome, with its name and folder, and "Follow it in YoLeo" (Fn06).', opened(SampleLinks.PAPER, { phase: 'started', ...STARTED }))
}

export const NotConnected = {
  name: 'Not connected',
  parameters: { applicationContext: mock() },
  render: () => popup('Not connected', 'The cloud isn’t connected: the form says the download will fail until it’s back, and still sends it (Fn07).', opened(SampleLinks.PAPER, { cloudState: 'notConnected' }))
}

export const NameLeftEmpty = {
  name: 'Name left empty',
  parameters: { applicationContext: mock() },
  render: () => popup('Name left empty', 'The name is cleared and the form sent: the field says so, focus moves to it, and nothing is sent (Fn19).', opened(SampleLinks.PAPER, { name: '' })),
  // sends the form as the button does: DownloadForm shows a field's message once the form is sent
  play: async ({ canvasElement }) => {
    const form = () => canvasElement.querySelector('form')
    await waitFor(() => expect(form()).not.toBeNull())
    form().requestSubmit()
    await waitFor(() => expect(canvasElement.querySelector('input[aria-invalid="true"]')).not.toBeNull())
  }
}

/** Opens the folder picker as a click does, so the preview and the accessibility check show it open. */
const openFolderPicker = async ({ canvasElement }) => {
  const button = () => canvasElement.querySelector('[data-controller~="yo-ui--folder-picker"] > button')
  await waitFor(() => expect(button()).not.toBeNull())
  await userEvent.click(button())
  await waitFor(() => expect(button().getAttribute('aria-expanded')).toBe('true'))
}

// Tree's exception (see tree.stories.js): an open item is named by its label only, as the APG tree view asks, which
// axe's label-content-name-mismatch reads as a name that leaves out its children's text.
const OPEN_ITEMS_NAMED_BY_LABEL = { id: 'label-content-name-mismatch', selector: '*:not([role="treeitem"][aria-expanded="true"])' }

export const ChoosingAFolder = {
  name: 'Choosing a folder',
  parameters: { a11y: { config: { rules: [OPEN_ITEMS_NAMED_BY_LABEL] } }, applicationContext: mock() },
  render: () => showcase(section({
    title: 'Choosing a folder',
    description: 'The folder picker, open on the folders Folders.List gave: My files, then each level as it is opened (Fn20).'
  }, html`<div class="tw:pb-96">${view('popup', { values: opened(SampleLinks.PAPER, { folderLevels: { '': levelOf(null), 'folder-yoleo': levelOf('folder-yoleo') } }) })}</div>`)),
  play: openFolderPicker
}

export const TheFolderFlags = {
  name: 'The folder flags',
  parameters: { applicationContext: mock() },
  render: () => popup(
    'The folder flags',
    'A folder other than the proposed one: "Always use this folder for <site>" and "Make it the default folder" (Fn26).',
    opened(SampleLinks.PAPER, { folderPath: '/YoLeo/Papers', folderLevels: { '': levelOf(null), 'folder-yoleo': levelOf('folder-yoleo') } })
  )
}

const LONG_NAMED = new DocumentLink({
  url: SampleLinks.LONG_TEXTS,
  format: 'pdf',
  text: 'Proceedings of the twelfth international workshop on the history of typography and the printed book, volume two'
})

export const LongTexts = {
  name: 'Long texts',
  parameters: { applicationContext: mock({ scan: () => [...SAMPLE.pageLinks, LONG_NAMED] }) },
  render: () => popup(
    'Long texts',
    'A long title, name and folder in the form (Fn21), and a long row name on the page (Fn22): they wrap or are cut, never widen the popup.',
    opened(SampleLinks.LONG_TEXTS, { pageLinks: [...PAGE_LINKS, LONG_NAMED.toObject()] })
  )
}

// --- The checks ------------------------------------------------------------------

export const NotAWebAddress = {
  name: 'Not a web address',
  parameters: { applicationContext: mock() },
  render: () => popup('Not a web address', 'Text that isn’t a link, once the field is left: the field’s message; nothing is sent (Fn10).', {
    link: 'attention is all you need',
    linkInvalid: true
  })
}

/**
 * A pasted link whose preview has checks.
 *
 * @param {string} title
 * @param {string} description
 * @param {string} url
 * @param {string} [phase] `blocked` when nothing can be sent
 * @returns {object} the story
 */
const checked = (title, description, url, phase = 'blocked') => ({
  name: title,
  parameters: { ...SEVERAL_VIEWS, applicationContext: mock() },
  render: () => state(title, description, opened(url, { from: 'field', phase }))
})

export const AWebPage = checked('A web page', 'The link opens a web page: the check alone, no form (Fn11).', SampleLinks.WEB_PAGE)
export const UnsupportedFormat = checked('Unsupported format', 'A format YoLeo can’t send: the preview and the check, no form (Fn12).', SampleLinks.UNSUPPORTED_FORMAT)
export const CouldNotRead = checked('Couldn’t read', 'The website answered 404: the check, and "Try again" (Fn13).', SampleLinks.UNREADABLE)
export const NoInternet = checked('No internet', 'The website couldn’t be reached: the check, and "Try again" (Fn14).', SampleLinks.OFFLINE)
export const SentBefore = checked('Sent before', 'The link was sent before: the check, and "Download again" (Fn15).', SampleLinks.SENT_BEFORE, 'ready')
export const OverTheLimit = checked('Over the limit', 'Larger than the site’s limit: the check links to Configurations (Fn16).', SampleLinks.OVER_SIZE_LIMIT, 'ready')
export const OverTheCloudLimit = checked('Over the cloud’s limit', 'Larger than the reMarkable cloud accepts.', SampleLinks.OVER_CLOUD_LIMIT, 'ready')
export const Several = checked('Several checks', 'Over the limit, sent before and plain HTTP, in the preview’s order (Fn17, Mx16).', SampleLinks.SEVERAL, 'ready')

// --- The page --------------------------------------------------------------------

export const Looking = {
  parameters: { ...SEVERAL_VIEWS, applicationContext: mock({ scan: () => new Promise(() => {}) }) },
  render: () => state('Looking', 'Pages.Scan is still reading the page: the list says so (Fn23).')
}

export const NoneFound = {
  name: 'None found',
  parameters: { ...SEVERAL_VIEWS, applicationContext: mock({ scan: () => [] }) },
  render: () => state('None found', 'The page links to no PDF or EPUB file (Fn24).')
}

export const PageCantBeRead = {
  name: 'The page can’t be read',
  parameters: {
    ...SEVERAL_VIEWS,
    applicationContext: mock({ scan: () => { throw new PageUnreadableError('a browser page') } })
  },
  render: () => state('The page can’t be read', 'A browser page (settings, a new tab, the store): paste a link instead (Fn25).')
}

export const ScanFails = {
  name: 'The scan fails',
  parameters: { ...SEVERAL_VIEWS, applicationContext: mock({ scan: () => { throw new Error('Pages.Scan failed') } }) },
  render: () => state('The scan fails', 'Pages.Scan failed for another reason, a bug: the list says YoLeo couldn’t look, and the error goes to the error handler.')
}

export const NoTab = {
  name: 'No tab',
  parameters: { applicationContext: mock({ sender: 'manager', scan: () => { throw new NoPageError('no tab') } }) },
  render: () => showcase(section({
    title: 'No tab',
    description: 'The Manager opened on its own, with no tab behind it: "On a page", and how to bring one (Mx24).'
  }, view('manager')))
}

// --- The side panel and the Manager -----------------------------------------------

export const SidePanel = {
  name: 'Side panel',
  parameters: { ...SEVERAL_VIEWS, applicationContext: mock({ sender: 'sidePanel' }) },
  render: () => showcase(section({
    title: 'Side panel',
    description: 'The open document is pinned above the list, with Close: nothing open (Sx01), a row chosen (Sx02), started.'
  }, column(
    example('Start', view('sidePanel')),
    example('A row chosen', view('sidePanel', { values: opened(SampleLinks.PAPER) })),
    example('Started', view('sidePanel', { values: opened(SampleLinks.PAPER, { phase: 'started', ...STARTED }) }))
  )))
}

export const Manager = {
  parameters: { ...SEVERAL_VIEWS, applicationContext: mock({ sender: 'manager' }) },
  render: () => showcase(section({
    title: 'Manager',
    description: 'The list on the start, the open document in the detail pane with its file and author: nothing open (Mx01), a page document ready (Mx04), several checks (Mx16), started.'
  }, column(
    example('Start', view('manager')),
    example('A page document ready', view('manager', { values: opened(SampleLinks.PAPER) })),
    example('Several checks', view('manager', { values: opened(SampleLinks.SEVERAL, { from: 'field' }) })),
    example('Started', view('manager', { values: opened(SampleLinks.PAPER, { phase: 'started', ...STARTED }) }))
  )))
}

// --- Failures --------------------------------------------------------------------

export const ThePreviewFails = {
  name: 'The preview fails',
  // nothing answers PreviewDownload: the context replies EventFailed, as the background does until it has a run
  parameters: { ...SEVERAL_VIEWS, applicationContext: mock({ setUp: () => {} }) },
  render: () => state('The preview fails', 'Downloads.Preview failed: "Couldn’t read the document", and "Try again", which reads it again.', opened(SampleLinks.PAPER, { from: 'field', phase: 'failed' }))
}

export const TheFoldersFail = {
  name: 'The folders fail',
  parameters: {
    ...SEVERAL_VIEWS,
    applicationContext: mock({ listFolders: () => { throw new BaseApi.CloudError('the cloud can’t be reached') } })
  },
  render: () => state('The folders fail', 'Folders.List failed: the picker says they can’t be listed, and the form still sends to the proposed folder.', opened(SampleLinks.PAPER, { foldersStatus: 'unavailable', folderLevels: {} }))
}

export const TheStartFails = {
  name: 'The start fails',
  parameters: {
    ...SEVERAL_VIEWS,
    applicationContext: mock({
      // Downloads.Start fails: an answer that throws gives an EventFailed, as the background does
      setUp: context => {
        answering(context)
        context.answer(StartDownload, () => { throw new Error('Downloads.Start failed') })
      }
    })
  },
  render: () => state('The start fails', 'Downloads.Start failed: back to the form, with "The download didn’t start. Try again."', opened(SampleLinks.PAPER, { startFailed: true }))
}

export const NotSetUp = {
  name: 'Not set up',
  parameters: {
    ...SEVERAL_VIEWS,
    // with no account, the answers give NoAccount, as Downloads.Preview and Downloads.Start do
    applicationContext: mock({ seed: fixtures => { fixtures.account = null } })
  },
  render: () => state('Not set up', 'No account is connected: Downloads.Preview answers NoAccount, and "Set up YoLeo first" takes its place.', opened(SampleLinks.PAPER, { phase: 'noAccount' }))
}
