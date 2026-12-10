import { html } from 'lit-html'
import { Attempt } from '../../models/attempt.js'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, example, section, showcase } from '../../../../.storybook/showcase.js'
import { DownloadDetailComponent } from './download_detail_component.js'
import {
  BOARD_LOGS, CANCELLED_ATTEMPT, DETAIL_WORDS, FAILED_AFTER_RETRIES, FAILED_SIGN_IN, FAILED_TOO_LARGE, INTERRUPTED_ATTEMPT, letter,
  PAUSED_ATTEMPT, QUEUED_ATTEMPT, REPORT_DOWNLOAD, RUNNING_AGAIN, RUNNING_FIRST, SENT_ATTEMPT, siteDown
} from './download_boards.js'

export default { title: 'Downloads/DownloadDetail', parameters: { layout: 'fullscreen' } }

// The design A′ boards ("Every status"): a Download and its Attempts, as the models hold them.

/** Sent on the third try, after the two failures, with the same logs. */
const SENT_AGAIN = new Attempt({ ...SENT_ATTEMPT.toObject(), id: 'letter-3', number: 3 })
const LOGS = new Map([...BOARD_LOGS, [SENT_AGAIN.id, BOARD_LOGS.get(SENT_ATTEMPT.id)]])

const BOARDS = {
  queued: { download: letter('queued'), attempts: [QUEUED_ATTEMPT] },
  runningFirst: { download: letter('reading'), attempts: [RUNNING_FIRST] },
  runningAgain: { download: letter('sending'), attempts: [FAILED_SIGN_IN, FAILED_TOO_LARGE, RUNNING_AGAIN] },
  paused: { download: letter('paused'), attempts: [PAUSED_ATTEMPT] },
  interrupted: { download: letter('interrupted'), attempts: [INTERRUPTED_ATTEMPT] },
  cancelled: { download: letter('cancelled'), attempts: [CANCELLED_ATTEMPT] },
  failed: { download: letter('failed'), attempts: [FAILED_SIGN_IN, FAILED_TOO_LARGE] },
  failedAfterRetries: { download: letter('failed'), attempts: [FAILED_AFTER_RETRIES] },
  sentFirst: { download: letter('onYourRemarkable'), attempts: [SENT_ATTEMPT] },
  sentAgain: { download: letter('onYourRemarkable'), attempts: [FAILED_SIGN_IN, FAILED_TOO_LARGE, SENT_AGAIN] },
  // The board shows the newest four; the two older ones are made up in the same words.
  many: {
    download: REPORT_DOWNLOAD,
    attempts: [['08:40', 1], ['08:55', 2], ['09:02', 3], ['09:12', 4], ['09:30', 5], ['09:41', 6]].map(([time, number]) => siteDown(number, time))
  }
}

/**
 * DownloadDetail options from a board, as `DownloadDetail.optionsFor` maps it.
 *
 * @param {{ download: import('../../models/download.js').Download, attempts: import('../../models/attempt.js').Attempt[] }} board
 * @param {string} [prefix] keeps the ids apart from another copy on the same page (light and dark)
 * @returns {object} DownloadDetail options
 */
const detailOptions = ({ download, attempts }, prefix = 'board') =>
  DownloadDetailComponent.optionsFor(download, attempts, { logs: LOGS, id: `${prefix}-download`, words: DETAIL_WORDS })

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
  render: () => {
    const options = detailOptions(board)
    return showcase(section({ title, description }, example(`${options.slots.state} · ${options.slots.stateFacts}`, pane(DownloadDetailComponent.render(options)))))
  }
})

export const Overview = {
  render: () => showcase(section({
    title: 'DownloadDetail',
    description: 'The Manager\'s download detail pane: the document\'s heading and details, then the Attempts tab with one card ' +
      'per attempt, newest first and only the newest open.'
  }, appearances(appearance => example('Failed · 2 attempts', halfPane(DownloadDetailComponent.render(detailOptions(BOARDS.failed, appearance)))))))
}

// The many board, so "Show 2 older attempts" can be tried; the playground takes the values as arguments of their own.
const { values: PLAYGROUND_VALUES, ...PLAYGROUND_OPTIONS } = detailOptions(BOARDS.many, 'playground')

export const Playground = playground(DownloadDetailComponent, {
  args: { ...PLAYGROUND_VALUES, ...PLAYGROUND_OPTIONS },
  frame: component => pane(component)
})

export const Queued = statusStory('Queued',
  'Its first attempt is queued, not started: the tab counts 0, and a blank slate says how many downloads are ahead.', BOARDS.queued)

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
