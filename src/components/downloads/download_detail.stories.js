import { html } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, example, section, showcase } from '../../../.storybook/showcase.js'
import DownloadDetail from './download_detail_controller.js'
import {
  attemptOptions, CANCELLED, D100, FAILED_AFTER_RETRIES, failedSignIn, failedTooLarge, INTERRUPTED, PAUSED, RUNNING_AGAIN,
  RUNNING_FIRST, SENT, siteDown
} from './download_boards.js'

export default { title: 'Downloads/DownloadDetail', parameters: { layout: 'fullscreen' } }

// The design A′ boards ("Every status"): the whole pane, in the words a view would pass.

const LETTER = 'Quarterly letter, Q3'
const LETTER_LINK = 'letters.example.org/2026/q3/quarterly-letter.pdf'

/**
 * The letter's details, as most boards show them.
 *
 * @param {string} started
 * @returns {string[][]} terms and values
 */
const letterDetails = started => [['Name', LETTER], ['Folder', '/YoLeo'], ['Format', 'PDF'], ['Configuration', 'Default'], ['Started', started]]

/** Sent on the third try, after the two failures. */
const SENT_AGAIN = {
  ...SENT,
  number: 3,
  details: [['Started by', 'You, with Try again'], ['Configuration', D100], ['Folder', '/YoLeo'], ['Saved as', '/YoLeo/Quarterly letter, Q3 · PDF, 48 pages, 62.4 MB']]
}

const BOARDS = {
  queued: {
    state: 'queued',
    stateWord: 'Queued',
    stateFacts: '2 downloads ahead',
    details: [['Name', LETTER], ['Folder', '/YoLeo'], ['Format', 'PDF, if the link gives one'], ['Configuration', 'Default'], ['Added', 'Today, 11:40'], ['Started', 'Not yet']],
    attempts: [],
    empty: {
      slots: {
        visual: { values: { name: 'clock' } },
        heading: 'No attempts yet',
        description: 'It is waiting for its turn: 2 downloads are ahead of it. The first attempt and its steps show up here when it starts.'
      }
    }
  },
  runningFirst: { state: 'reading', stateWord: 'Downloading', stateFacts: 'attempt 1', details: letterDetails('Today, 11:41'), attempts: [RUNNING_FIRST] },
  runningAgain: {
    state: 'sending',
    stateWord: 'Sending',
    stateFacts: 'attempt 3',
    details: letterDetails('Today, 10:31'),
    attempts: [RUNNING_AGAIN, failedTooLarge(), failedSignIn()]
  },
  paused: { state: 'paused', stateWord: 'Paused', stateFacts: 'attempt 1', details: letterDetails('Today, 11:41'), attempts: [PAUSED] },
  interrupted: { state: 'interrupted', stateWord: 'Interrupted', stateFacts: 'attempt 1', details: letterDetails('Today, 09:12'), attempts: [INTERRUPTED] },
  cancelled: { state: 'cancelled', stateWord: 'Cancelled', stateFacts: 'attempt 1', details: letterDetails('Today, 11:41'), attempts: [CANCELLED] },
  failed: { state: 'failed', stateWord: 'Failed', stateFacts: '2 attempts', details: letterDetails('Today, 10:31'), attempts: [failedTooLarge(), failedSignIn()] },
  failedAfterRetries: { state: 'failed', stateWord: 'Failed', stateFacts: 'attempt 1', details: letterDetails('Today, 11:41'), attempts: [FAILED_AFTER_RETRIES] },
  sentFirst: { state: 'onYourRemarkable', stateWord: 'On your reMarkable', stateFacts: '/YoLeo', details: letterDetails('Today, 11:02'), attempts: [SENT] },
  sentAgain: {
    state: 'onYourRemarkable',
    stateWord: 'On your reMarkable',
    stateFacts: '3 attempts',
    details: letterDetails('Today, 10:31'),
    attempts: [SENT_AGAIN, failedTooLarge(), failedSignIn()]
  },
  many: {
    state: 'failed',
    title: 'Annual report 2025',
    link: 'example-corp.com/investors/annual-report-2025.pdf',
    stateWord: 'Failed',
    stateFacts: '6 attempts',
    details: [['Name', 'Annual report 2025'], ['Folder', '/YoLeo/Reports'], ['Format', 'PDF'], ['Configuration', 'Default'], ['Started', 'Yesterday, 18:05']],
    // The board shows the newest four; the two older ones are made up in the same words.
    attempts: [
      siteDown(6, '09:41'),
      siteDown(5, '09:30'),
      siteDown(4, '09:12'),
      siteDown(3, '08:55'),
      siteDown(2, '08:40'),
      { ...siteDown(1, '18:05'), time: 'Yesterday, 18:05 · 31 s' }
    ],
    showOlderLabel: 'Show 2 older attempts'
  }
}

/**
 * DownloadDetail options from a board.
 *
 * @param {object} board
 * @param {string} [prefix] keeps the ids apart from another copy on the same page (light and dark)
 * @returns {object} DownloadDetail options
 */
const detailOptions = ({ state, title = LETTER, link = LETTER_LINK, stateWord, stateFacts, details, attempts, empty, showOlderLabel = '' }, prefix = 'board') => ({
  id: `${prefix}-download`,
  values: { state, format: state === 'queued' ? '' : 'PDF', navLabel: 'Download', attemptsLabel: 'Attempts', showOlderLabel },
  slots: {
    title,
    state: stateWord,
    stateFacts,
    link,
    details: { slots: { items: details.map(([term, value]) => ({ slots: { term, default: value } })) } },
    attempts: attempts.map(attempt => attemptOptions(attempt, prefix)),
    empty
  }
})

/**
 * As wide as the Manager's detail pane inside its padding, never wider than
 * a narrow canvas. Width classes are written out in full, so Tailwind
 * generates them.
 *
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const pane = (content) => html`<div class="tw:w-[560px] tw:max-w-[calc(100vw-6rem)]">${content}</div>`

/**
 * A pane in a light or dark panel: from md, never wider than half the canvas.
 *
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const halfPane = (content) => html`<div class="tw:w-[560px] tw:max-w-[calc(100vw-6rem)] tw:md:max-w-[calc(50vw-5rem)]">${content}</div>`

/**
 * A story with one board: a section with its heading and sentence, and the pane.
 *
 * @param {string} title
 * @param {string} description
 * @param {object} board
 * @returns {{ name: string, render: () => HTMLElement }}
 */
const statusStory = (title, description, board) => ({
  name: title,
  render: () => showcase(section({ title, description }, example(`${board.stateWord} · ${board.stateFacts}`, pane(DownloadDetail.render(detailOptions(board))))))
})

export const Overview = {
  render: () => showcase(section({
    title: 'DownloadDetail',
    description: 'The Manager\'s download detail pane: the document\'s heading and details, then the Attempts tab with one card ' +
      'per attempt, newest first and only the newest open.'
  }, appearances(appearance => example('Failed · 2 attempts', halfPane(DownloadDetail.render(detailOptions(BOARDS.failed, appearance)))))))
}

// The many board, so "Show 2 older attempts" can be tried; the playground takes the values as arguments of their own.
const { values: PLAYGROUND_VALUES, ...PLAYGROUND_OPTIONS } = detailOptions(BOARDS.many, 'playground')

export const Playground = playground(DownloadDetail, {
  args: { ...PLAYGROUND_VALUES, ...PLAYGROUND_OPTIONS },
  frame: component => pane(component)
})

export const Queued = statusStory('Queued',
  'No attempts yet: the tab counts 0, and a blank slate says how many downloads are ahead.', BOARDS.queued)

export const RunningFirst = statusStory('Running, first attempt',
  'The only attempt is open on the step it is on, with its bar and live log lines.', BOARDS.runningFirst)

export const RunningAgain = statusStory('Running again',
  'The third attempt runs, open; the two that failed before it are folded under it.', BOARDS.runningAgain)

export const Paused = statusStory('Paused',
  'The attempt keeps its bar, muted, and the step where it paused.', BOARDS.paused)

export const Interrupted = statusStory('Interrupted',
  'The browser closed mid-download: the state line and the card say so in the attention tone.', BOARDS.interrupted)

export const Cancelled = statusStory('Cancelled',
  'The user cancelled it: nothing stands out, and the card says where it stopped.', BOARDS.cancelled)

export const Failed = statusStory('Failed',
  'Two attempts failed, for reasons a change fixes: the newest is open on the step that failed.', BOARDS.failed)

export const FailedAfterRetries = statusStory('Failed after automatic retries',
  'One attempt tried sending three more times on its own before failing; its log shows each retry.', BOARDS.failedAfterRetries)

export const SentFirst = statusStory('Sent on the first try',
  'On the reMarkable: the state line says where, and the card where it was saved.', BOARDS.sentFirst)

export const SentAgain = statusStory('Sent on the third try',
  'The newest attempt succeeded; the two failures before it stay in the history, folded.', BOARDS.sentAgain)

export const Many = statusStory('Many attempts',
  'Six attempts: the newest four show, and a button shows the two older ones, all counted in the tab.', BOARDS.many)
