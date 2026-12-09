import { html } from 'lit-html'
import { expect, waitFor } from 'storybook/test'
import { MockScript, MockStep } from '../../context/mock/mock_script.js'
import { ListManager } from '../../managers/notices/list_manager.js'
import { Notice } from '../../models/notice.js'
import { appearances, example, section, showcase } from '../../../../.storybook/showcase.js'
import { playground } from '../../../../.storybook/playground.js'
import { TimeFormat } from '../../../lib/utils/time_format.js'

/**
 * What the surfaces' Notices section stories share: the vault each story
 * seeds, the box a section sits in, and the stories every surface has.
 */

// A section fills the frame's main: these boxes stand in for it, at the popup's, the side panel's and the Manager's
// content sizes, never wider than the canvas.
const SIZES = {
  popup: 'tw:w-[min(400px,calc(100vw-3rem))] tw:h-[520px]',
  sidePanel: 'tw:w-[min(330px,calc(100vw-3rem))] tw:h-[860px]',
  manager: 'tw:w-[min(1120px,calc(100vw-3rem))] tw:h-[760px]'
}
const BOX = 'tw:max-w-full tw:flex tw:flex-col tw:bg-page tw:text-ink tw:border tw:border-line'

// Several sections on one canvas repeat what is once per page: the pinned block's name and the banner's.
const SEVERAL_SECTIONS = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } }

/**
 * A surface's section, in a box the size of the frame's main there. The layout draws the frame around it.
 *
 * @param {typeof import('./base_notices_section.js').BaseNoticesSection} Section
 * @param {object} [options]
 * @param {object} [options.values] the section's values
 * @returns {import('lit-html').TemplateResult}
 */
export const view = (Section, { values = {} } = {}) => html`
  <div class="${SIZES[Section.surface]} ${BOX}">${Section.render({ values })}</div>`

// --- The mock ------------------------------------------------------------------

const DAY_IN_MS = 24 * 60 * 60 * 1000

/**
 * Moves the sample notices to today, keeping their gaps, so the times read "Today", "Yesterday", then the date.
 *
 * @param {Notice[]} notices newest first, not saved yet
 */
const moveToToday = notices => {
  if (notices.length === 0) return
  const days = new TimeFormat().daysAgo(notices[0].at)
  notices.forEach(notice => { notice.at = new Date(Date.parse(notice.at) + days * DAY_IN_MS).toISOString() })
}

/**
 * The story's vault: the sample notices, moved to today and changed by the story, which the view lists through
 * `Notices.List` and changes through the other Notices page managers.
 *
 * @param {object} [options]
 * @param {(notices: Notice[]) => Notice[]} [options.notices] changes the sample notices
 * @param {(context: object) => void} [options.setUp] what the context plays
 * @returns {object} the story's `parameters.applicationContext`
 */
export const mock = ({ notices = each => each, setUp } = {}) => ({
  seed: fixtures => {
    moveToToday(fixtures.notices)
    fixtures.notices = notices(fixtures.notices)
  },
  setUp
})

/**
 * @param {() => Promise<object[]>} answer what `Notices.List` answers in the story
 * @returns {object} the story's `parameters.applicationContext`
 */
const listing = answer => ({ ...mock(), calls: () => new Map([[ListManager, answer]]) })

/**
 * @param {{ fixtures: import('../../context/mock/mock_fixtures.js').MockFixtures }} loaded the story's
 * @param {string} kind
 * @returns {string} the id the sample notice of that kind was saved with
 */
export const idOf = ({ fixtures }, kind) => fixtures.notices.find(notice => notice.kind === kind).id

/**
 * A story's `play`: waits until each section's open notice is marked read, so the story's cleanup never deletes its
 * vault while a section still writes it.
 *
 * @param {{ canvasElement: HTMLElement }} storyContext
 * @returns {Promise<void>}
 */
export const openedNoticesSettle = async ({ canvasElement }) => {
  const sections = [...canvasElement.querySelectorAll('[data-component$="--sections--notices-section"]')]
  await waitFor(() => sections.forEach(element => {
    const value = name => element.getAttribute(`data-${element.dataset.controller}-${name}-value`)
    const notice = JSON.parse(value('notices')).find(each => each.id === value('item'))
    expect(notice.read).toBe(true)
  }))
}

export const LONG_TITLE = 'Couldn’t send “Proceedings of the twelfth international workshop on the history of typography and the printed book, volume two”'
export const LONG_MESSAGE = 'The website answered with a page asking to sign in instead of the document, three times in a row. ' +
  'Sign in to the website in this browser, then try again: YoLeo reads the document as you would, with your session.'

// --- The stories every surface has -------------------------------------------------

// The section's own state (the phase, the notices, the filters, the toast) is left to it: only the layout's values
// have controls.
const OWN_STATE = ['phase', 'notices', 'query', 'unreadOnly', 'kinds', 'when', 'confirming', 'toastMessage', 'toastVariant', 'status']

/**
 * The stories every surface's Notices section has, each on that surface.
 *
 * @param {typeof import('./base_notices_section.js').BaseNoticesSection} Section
 * @param {string} name the surface, as the stories say it
 * @returns {Record<string, object>} the stories, by export name
 */
export const sectionStories = (Section, name) => {
  const state = (title, description, values = {}) => showcase(section({ title, description }, view(Section, { values })))

  return {
    Overview: {
      parameters: { ...SEVERAL_SECTIONS, applicationContext: mock() },
      render: () => showcase(section({
        title: `Notices · ${name}`,
        description: 'What YoLeo has to tell the user: the header with "Mark all as read" while any is unread, the ' +
          'search and the Filter menu, the count, and the notices on a timeline, newest first, grouped by day, each ' +
          'with its time, its kind\'s icon on the rail and its follow-up. Every state comes from the story\'s vault, ' +
          'through the page managers.'
      }, appearances(() => example(name, view(Section)))))
    },
    Playground: {
      ...playground(Section, {
        argTypes: Object.fromEntries(OWN_STATE.map(each => [each, { table: { disable: true } }])),
        frame: component => html`<div class="${SIZES[Section.surface]} ${BOX}">${component}</div>`
      }),
      parameters: { applicationContext: mock() }
    },
    Loading: {
      // Notices.List never answers
      parameters: { applicationContext: listing(() => new Promise(() => {})) },
      render: () => state('Loading', 'The timeline is busy, with its loading entries, until the notices come (Nm09).')
    },
    CouldNotLoad: {
      name: 'Couldn’t load',
      // Notices.List fails, as when the vault cannot be read
      parameters: { applicationContext: listing(() => Promise.reject(new Error('The story’s notices could not be read'))) },
      render: () => state('Couldn’t load', 'Notices.List failed: the danger Blankslate, with Try again, which lists them again.')
    },
    Empty: {
      parameters: { applicationContext: mock({ notices: () => [] }) },
      render: () => state('Empty', 'No notices yet: YoLeo says what it will show here (UC51).')
    },
    UnreadOnlyWithASearch: {
      name: 'Unread only, with a search',
      parameters: { applicationContext: mock() },
      render: () => state('Unread only, with a search', 'A search and the "Unread only" filter: its token, and the count of what they leave (Np05, Nm05).', {
        query: 'board',
        unreadOnly: true
      })
    },
    NoResults: {
      name: 'No results',
      parameters: { applicationContext: mock() },
      render: () => state('No results', 'Nothing matches the search and the filters: "Clear search and filters" (UC52).', {
        query: 'invoice',
        kinds: ['connection']
      })
    },
    AllRead: {
      name: 'All read',
      parameters: { applicationContext: mock({ notices: notices => notices.map(notice => { notice.read = true; return notice }) }) },
      render: () => state('All read', 'Nothing is unread: no "Mark all as read", and every square is tinted (Np07, Nm07).')
    },
    RemoveAll: {
      name: 'Remove all',
      parameters: { applicationContext: mock() },
      render: () => state('Remove all', 'More\'s "Remove all notices…" asks first; "Keep them" is focused (UC66, SH-4).', { confirming: true })
    },
    ANewNotice: {
      name: 'A new notice',
      parameters: {
        applicationContext: mock({
          setUp: context => {
            const notice = {
              id: 'notice-story-new',
              kind: 'onYourRemarkable',
              title: '“Field notes on reading” is on your reMarkable',
              message: 'It is in /YoLeo/Essays.',
              at: new Date().toISOString(),
              read: false
            }
            context.play(new MockScript([new MockStep({ afterMs: 2000, event: new Notice.Events.NoticeCreated(notice, { sender: 'background' }) })]))
          }
        })
      },
      render: () => state('A new notice', 'Two seconds in, YoLeo records one: it goes on top, unread, and the status region says it once.')
    },
    NotConnected: {
      name: 'Not connected',
      parameters: { applicationContext: mock() },
      render: () => state('Not connected', 'The cloud is not connected: the flush Banner under the header (Nm14, decision 7).', { cloudState: 'notConnected' })
    },
    CheckingTheConnection: {
      name: 'Checking the connection',
      parameters: { applicationContext: mock() },
      play: openedNoticesSettle,
      render: (_, { loaded }) => state(
        'Checking the connection',
        '“Check the connection” checks the cloud from the page: its button shows a Spinner meanwhile, then a Toast says what the check found. In Storybook the browser keeps the page from the cloud, so the check finds it not connected.',
        { cloudState: 'checking', item: idOf(loaded, 'connection') }
      )
    },
    LongTexts: {
      name: 'Long texts',
      parameters: {
        applicationContext: mock({
          notices: notices => notices.map((notice, index) => {
            if (index < 2) Object.assign(notice, { title: LONG_TITLE, message: LONG_MESSAGE })
            return notice
          })
        })
      },
      play: openedNoticesSettle,
      render: (_, { loaded }) => state('Long texts', 'Long titles and messages wrap, on the timeline and in the details (Np13, Nm13).', {
        item: idOf(loaded, 'failed')
      })
    }
  }
}
