import { html } from 'lit-html'
import { DownloadProgress } from '../../app/context/mock/download_progress.js'
import { DownloadsAnswers } from '../../app/context/mock/downloads_answers.js'
import { ConnectivityCheckManager } from '../../app/managers/cloud/connectivity_check_manager.js'
import { ListManager } from '../../app/managers/downloads/list_manager.js'
import { OpenManagerManager } from '../../app/managers/pages/open_manager_manager.js'
import { appearances, column, example, section, showcase } from '../../../.storybook/showcase.js'
import { playground } from '../../../.storybook/playground.js'
import { TimeFormat } from '../common/formats.js'
import AppLayout from '../layout/app_layout_controller.js'
import DownloadsSection from './downloads_section_controller.js'

export default { title: 'Downloads/DownloadsSection', parameters: { layout: 'fullscreen' } }

// A section fills the frame's main: these boxes stand in for it, at the popup's, the side panel's and the Manager's
// content sizes, never wider than the canvas. "In the app" shows it in the frame itself.
const SIZES = {
  popup: 'tw:w-[min(424px,calc(100vw-3rem))] tw:h-[560px]',
  sidePanel: 'tw:w-[min(344px,calc(100vw-3rem))] tw:h-[860px]',
  manager: 'tw:w-[min(1120px,calc(100vw-3rem))] tw:h-[720px]'
}

// Several sections on one canvas repeat what is once per page: the pinned block's name.
const SEVERAL_SECTIONS = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } }

/**
 * The section on a surface, in a box the size of the frame's main there.
 *
 * @param {string} surface
 * @param {object} [values] the section's values
 * @returns {import('lit-html').TemplateResult}
 */
const view = (surface, values = {}) => html`
  <div class="${SIZES[surface]} tw:max-w-full tw:flex tw:flex-col tw:bg-page tw:text-ink tw:border tw:border-line">
    ${DownloadsSection.render({ surface, values })}
  </div>`

// --- The mock ------------------------------------------------------------------

const DAY_IN_MS = 24 * 60 * 60 * 1000

/**
 * Moves an ISO time by whole days.
 *
 * @param {string|null} at
 * @param {number} days
 * @returns {string|null}
 */
const movedBy = (at, days) => (at === null ? null : new Date(Date.parse(at) + days * DAY_IN_MS).toISOString())

/**
 * The sample downloads moved to today, keeping their times of day, so the rows read "Today".
 *
 * @param {import('../../app/context/mock/mock_fixtures.js').MockFixtures} fixtures
 */
const recent = fixtures => {
  const days = new TimeFormat().daysAgo(fixtures.downloads[0].download.requestedAt)
  fixtures.downloads.forEach(({ download, attempts }) => {
    download.requestedAt = movedBy(download.requestedAt, days)
    attempts.forEach(attempt => {
      attempt.startedAt = movedBy(attempt.startedAt, days)
      attempt.finishedAt = movedBy(attempt.finishedAt, days)
      attempt.steps = attempt.steps.map(step => ({ ...step, startedAt: movedBy(step.startedAt, days), endedAt: movedBy(step.endedAt, days) }))
    })
  })
}

/**
 * The context answers the Downloads managers from the story's vault, through the models.
 *
 * @param {import('../../app/context/mock/mock_application_context.js').MockApplicationContext} context
 */
const answering = context => new DownloadsAnswers({ context }).register()

/**
 * The sample a story's vault was seeded with, as its seed left it. The vault gives each download its id as it saves
 * it, on these same models, so once the story has loaded they name the downloads it opens or moves.
 */
class StorySample {
  /** @type {import('../../app/context/mock/mock_fixtures.js').MockFixtures|null} */
  #fixtures = null

  /** @param {import('../../app/context/mock/mock_fixtures.js').MockFixtures} fixtures the seed's, before the vault saves them */
  keep (fixtures) {
    this.#fixtures = fixtures
  }

  /**
   * @param {number} index a sample download's
   * @returns {string} its id, as the vault saved it
   */
  idAt (index) {
    return this.#fixtures.downloads[index].download.id
  }

  /**
   * @param {number} index a sample download's
   * @returns {DownloadProgress} it moving on from its latest attempt, as the worker would move it
   */
  progressAt (index) {
    const { download, attempts } = this.#fixtures.downloads[index]
    return new DownloadProgress({ download: download.toObject(), attempt: attempts.at(-1).toObject() })
  }
}

/**
 * @param {object} [options]
 * @param {(fixtures: object) => void} [options.seed] changes the sample, after it moved to today
 * @param {StorySample} [options.sample] keeps the sample as the seed left it
 * @param {(context: object) => void} [options.setUp] what the context does
 * @param {() => Promise<object[]>} [options.list] what `Downloads.List.call()` does, when not reading the vault
 * @returns {object} the story's `parameters.applicationContext`
 */
const mock = ({ seed = () => {}, sample, setUp = answering, list } = {}) => ({
  seed: fixtures => {
    recent(fixtures)
    seed(fixtures)
    sample?.keep(fixtures)
  },
  setUp,
  ...(list && { calls: () => new Map([[ListManager, list]]) })
})

// The sample's downloads, one in each state, newest first: where the reading, paused, failed and sent ones are.
const READING_INDEX = 0
const PAUSED_INDEX = 3
const FAILED_INDEX = 6
const SENT_INDEX = 7

const LONG_TITLE = 'Proceedings of the twelfth international workshop on the history of typography and the printed book, volume two'
const LONG_LINK = 'https://proceedings.example.org/workshops/history-of-typography/twelfth/volume-two/complete-proceedings-with-appendices.pdf'

// --- Stories -------------------------------------------------------------------

export const Overview = {
  parameters: { ...SEVERAL_SECTIONS, applicationContext: mock() },
  render: () => showcase(section({
    title: 'DownloadsSection',
    description: 'What YoLeo is sending to the reMarkable, and what it sent, on the popup, the side panel and the ' +
      'Manager (Dp01, Ds01, Dm01): the header with More, the interrupted downloads\' Banner, the download under way ' +
      'pinned on the side panel, the search and the Filter menu, the count and the downloads, newest first. Every ' +
      'state comes from the mock, through the managers.'
  },
  // labels rather than group() headings: an h3 after the section's h1 would skip a level
  appearances(() => column(
    example('Popup', view('popup')),
    example('Side panel', view('sidePanel')),
    example('Manager', view('manager'))
  ))))
}

// The section's own state (the phase, the downloads, the filters, the toast) is left to it: only the app layout's
// values have controls.
const OWN_STATE = ['phase', 'downloads', 'attempts', 'query', 'stateFilters', 'period', 'confirming', 'removingId', 'toastMessage', 'toastVariant', 'status']

export const Playground = {
  ...playground(DownloadsSection, {
    argTypes: Object.fromEntries(OWN_STATE.map(name => [name, { table: { disable: true } }])),
    frame: (component, { surface }) => html`
      <div class="${SIZES[surface ?? 'popup']} tw:max-w-full tw:flex tw:flex-col tw:bg-page tw:text-ink tw:border tw:border-line">${component}</div>`
  }),
  parameters: { applicationContext: mock() }
}

// The pages' sizes, as Layout/AppLayout's stories have them: the popup's 480×600 (decision 1), a side panel 400px
// wide, and a Manager tab, in a box that scrolls when the canvas is narrower.
const PAGE_SIZES = {
  popup: 'tw:w-[480px] tw:h-[600px]',
  sidePanel: 'tw:w-[400px] tw:h-[860px]',
  manager: 'tw:w-[1280px] tw:h-[720px]'
}

/**
 * The section as the pages show it: in the app layout, on its surface, at the page's size.
 *
 * @param {string} surface
 * @returns {import('lit-html').TemplateResult}
 */
const inTheApp = surface => html`
  <div class="tw:w-fit tw:max-w-full tw:overflow-auto tw:border tw:border-line">
    <div class=${PAGE_SIZES[surface]}>
      ${AppLayout.render({ surface, values: { section: 'downloads', version: '1.0.0' }, props: { sections: { downloads: DownloadsSection } } })}
    </div>
  </div>`

export const InTheApp = {
  name: 'In the app',
  // the layouts follow the preview's address, which Storybook keeps from one story to the next: it starts with none
  beforeEach: () => { window.history.replaceState(null, '', window.location.pathname + window.location.search) },
  parameters: {
    // several pages on one canvas repeat what is once per page: a main, and the navigation's name
    a11y: { config: { rules: [{ id: 'landmark-no-duplicate-main', enabled: false }, { id: 'landmark-unique', enabled: false }] } },
    applicationContext: {
      ...mock(),
      // the layout checks the cloud, and may open the Manager: neither is there in a story
      calls: () => new Map([[ConnectivityCheckManager, async () => 'connected'], [OpenManagerManager, async () => {}]])
    }
  },
  render: () => showcase(section({
    title: 'In the app',
    description: 'The section in the app layout, which draws the frame around it: the navigation rail or the top ' +
      'bar, with Downloads current, and the footer (docs/design/pages.md).'
  }, column(
    example('Popup', inTheApp('popup')),
    example('Side panel', inTheApp('sidePanel')),
    example('Manager', inTheApp('manager'))
  )))
}

/**
 * One state on the popup and the Manager.
 *
 * @param {string} title
 * @param {string} description
 * @param {object} [values] the section's values
 * @returns {import('lit-html').TemplateResult}
 */
const state = (title, description, values = {}) => showcase(section({ title, description }, column(
  example('Popup', view('popup', values)),
  example('Manager', view('manager', values))
)))

export const Loading = {
  // Downloads.List never answers: the list stays busy
  parameters: { ...SEVERAL_SECTIONS, applicationContext: mock({ list: () => new Promise(() => {}) }) },
  render: () => state('Loading', 'The list is busy, with its loading rows, until the downloads come (Dp10).')
}

export const CouldNotLoad = {
  name: 'Couldn’t load',
  // the vault can't be read
  parameters: { ...SEVERAL_SECTIONS, applicationContext: mock({ list: () => Promise.reject(new Error('The story\'s vault could not be read')) }) },
  render: () => state('Couldn’t load', 'Downloads.List failed: the danger Blankslate, with Try again, which lists them again (UC12).')
}

export const Empty = {
  parameters: { ...SEVERAL_SECTIONS, applicationContext: mock({ seed: fixtures => { fixtures.downloads = [] } }) },
  render: () => state('Empty', 'No downloads yet: what will show here, and "New download", which asks the app layout for that section (Dp09).')
}

export const SearchAndAFilter = {
  name: 'Search and a filter',
  parameters: { ...SEVERAL_SECTIONS, applicationContext: mock() },
  render: () => state('Search and a filter', 'A search and the "In progress" filter: its token, and the count of what they leave (Dp07).', {
    query: 'notes',
    stateFilters: ['inProgress']
  })
}

export const NoResults = {
  name: 'No results',
  parameters: { ...SEVERAL_SECTIONS, applicationContext: mock() },
  render: () => state('No results', 'Nothing matches the search and the filters: "Clear search and filters" (UC13).', {
    query: 'invoice',
    stateFilters: ['failed']
  })
}

export const NotConnected = {
  name: 'Not connected',
  parameters: { ...SEVERAL_SECTIONS, applicationContext: mock() },
  render: () => state('Not connected', 'The cloud is not connected: the flush Banner under the header, in place of the interrupted downloads\' (decision 7).', { cloudState: 'notConnected' })
}

export const Interrupted = {
  parameters: {
    ...SEVERAL_SECTIONS,
    applicationContext: mock({
      // the paused download was interrupted too: two of them
      seed: fixtures => {
        const { download, attempts } = fixtures.downloads[PAUSED_INDEX]
        download.state = 'interrupted'
        attempts.at(-1).state = 'interrupted'
      }
    })
  },
  render: () => state('Interrupted', 'Two downloads stopped when the browser closed: the Banner offers "Resume both" (Dp16, Ds16, UC35).')
}

const REMOVE_ONE = new StorySample()

export const RemoveOne = {
  name: 'Remove one',
  parameters: { applicationContext: mock({ sample: REMOVE_ONE }) },
  render: () => showcase(section({
    title: 'Remove one',
    description: '"Remove from the list…" asks first; "Keep it" is focused (UC20, SH-4). Confirming removes it, and a Toast says so.'
  }, view('popup', { confirming: 'remove', removingId: REMOVE_ONE.idAt(FAILED_INDEX) })))
}

export const RemoveFinished = {
  name: 'Remove finished downloads',
  parameters: { applicationContext: mock() },
  render: () => showcase(section({
    title: 'Remove finished downloads',
    description: 'More\'s "Remove finished downloads…" asks first (UC22, SH-4): the documents stay on the reMarkable, and the downloads under way stay in the list.'
  }, view('popup', { confirming: 'clear' })))
}

const MOVING = new StorySample()

export const ADownloadMoving = {
  name: 'A download moving',
  parameters: {
    ...SEVERAL_SECTIONS,
    applicationContext: mock({
      sample: MOVING,
      // setUp comes once the vault saved the sample, with its ids
      setUp: context => {
        answering(context)
        context.play(MOVING.progressAt(READING_INDEX).script)
      }
    })
  },
  render: () => showcase(section({
    title: 'A download moving',
    description: 'The reading download goes on, as the worker would move it: its row, the pinned card and its bar follow, then it is on the reMarkable.'
  }, column(
    example('Side panel', view('sidePanel')),
    example('Manager', view('manager'))
  )))
}

export const LongTexts = {
  name: 'Long texts',
  parameters: {
    ...SEVERAL_SECTIONS,
    applicationContext: mock({
      seed: fixtures => fixtures.downloads.slice(0, 2).forEach(({ download }) => {
        download.name = LONG_TITLE
        download.link = LONG_LINK
      })
    })
  },
  render: () => state('Long texts', 'Long titles and links are cut as the rows cut them (Dp23).')
}

export const Popup = {
  parameters: { applicationContext: mock() },
  render: () => showcase(section({ title: 'Popup', description: 'The list (Dp01).' }, view('popup')))
}

const POPUP_DETAILS = new StorySample()

export const PopupDetails = {
  name: 'Popup details',
  parameters: { ...SEVERAL_SECTIONS, applicationContext: mock({ sample: POPUP_DETAILS }) },
  render: () => showcase(section({
    title: 'Popup details',
    description: 'An open download is the popup\'s drill-in: "Details and log" with Back, then its details (Dp19, Dp20).'
  }, column(
    example('Failed (Dp19)', view('popup', { currentItemId: POPUP_DETAILS.idAt(FAILED_INDEX) })),
    example('On your reMarkable (Dp20)', view('popup', { currentItemId: POPUP_DETAILS.idAt(SENT_INDEX) }))
  )))
}

export const SidePanelNow = {
  name: 'Side panel, Now',
  parameters: { applicationContext: mock() },
  render: () => showcase(section({
    title: 'Side panel, Now',
    description: 'With no download open, the one under way is pinned above the list, "Now" (Ds01).'
  }, view('sidePanel')))
}

const SIDE_PANEL_SELECTED = new StorySample()

export const SidePanelSelected = {
  name: 'Side panel, Selected',
  parameters: { applicationContext: mock({ sample: SIDE_PANEL_SELECTED }) },
  render: () => showcase(section({
    title: 'Side panel, Selected',
    description: 'The open download is pinned above the list, "Selected", with Close (Ds03).'
  }, view('sidePanel', { currentItemId: SIDE_PANEL_SELECTED.idAt(FAILED_INDEX) })))
}

const MANAGER = new StorySample()

export const Manager = {
  parameters: { applicationContext: mock({ sample: MANAGER }) },
  render: () => showcase(section({
    title: 'Manager',
    description: 'The list on the left, the open download on the right; its row is current (Dm01).'
  }, view('manager', { currentItemId: MANAGER.idAt(FAILED_INDEX) })))
}
