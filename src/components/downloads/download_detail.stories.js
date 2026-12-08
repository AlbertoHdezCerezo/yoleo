import { html } from 'lit-html'
import { Attempt } from '../../app/models/attempt.js'
import { Download } from '../../app/models/download.js'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, section, showcase } from '../../../.storybook/showcase.js'
import List from '../common/list_controller.js'
import ListDetailLayout from '../layout/list_detail_layout_controller.js'
import SidePanelPinnedArea from '../layout/side_panel_pinned_area_controller.js'
import DownloadDetail from './download_detail_controller.js'
import {
  CANCELLED_ATTEMPT, DETAIL_WORDS, FAILED_AFTER_RETRIES, FAILED_SIGN_IN, FAILED_TOO_LARGE, INTERRUPTED_ATTEMPT, letter,
  PAUSED_ATTEMPT, QUEUED_ATTEMPT, REPORT_DOWNLOAD, RUNNING_AGAIN, RUNNING_FIRST, SENT_ATTEMPT, siteDown
} from './download_boards.js'

export default { title: 'Downloads/DownloadDetail', parameters: { layout: 'fullscreen' } }

// The design A′ boards ("Every status"): a Download and its Attempts, as the models hold them.

/** Sent on the third try, after the two failures. */
const SENT_AGAIN = new Attempt({ ...SENT_ATTEMPT.toObject(), id: 'letter-3', number: 3 })

/**
 * A Button's options: its words, its icon and whatever the board adds.
 *
 * @param {string} word
 * @param {string} name the icon's
 * @param {object} [options] the Button's other options
 * @returns {object} Button options
 */
const button = (word, name, options = {}) => ({ ...options, slots: { default: word, leadingVisual: { values: { name } } } })

const PAUSE = button('Pause', 'pause')
const RESUME = button('Resume', 'play', { variant: 'primary' })
const CANCEL = button('Cancel', 'x')
const TRY_AGAIN = button('Try again', 'retry', { variant: 'primary' })
const SEND_AGAIN = button('Send again', 'retry', { variant: 'primary' })
const OPEN_IN_DOCUMENTS = button('Open in Documents', 'file', { variant: 'primary' })
const REMOVE = button('Remove', 'trash', { variant: 'invisible' })

/**
 * "Open the link": a real link to the document's address, in a new tab.
 *
 * @param {import('../../app/models/download.js').Download} download
 * @returns {object} Button options
 */
const openTheLink = download => button('Open the link', 'external', { tag: 'a', attributes: { href: download.link, target: '_blank' } })

/**
 * A board: the download, its attempts, and the buttons its state allows (Dp19, Dp20), as a view passes them.
 *
 * @param {import('../../app/models/download.js').Download} download
 * @param {import('../../app/models/attempt.js').Attempt[]} attempts
 * @param {object[]} before the state's buttons before "Open the link"
 * @param {object[]} [after] the buttons after it
 * @returns {object}
 */
const board = (download, attempts, before, after = []) => ({ download, attempts, buttons: [...before, openTheLink(download), ...after] })

const BOARDS = {
  queued: board(letter('queued'), [QUEUED_ATTEMPT], [CANCEL]),
  runningFirst: board(letter('reading'), [RUNNING_FIRST], [PAUSE, CANCEL]),
  runningAgain: board(letter('sending'), [FAILED_SIGN_IN, FAILED_TOO_LARGE, RUNNING_AGAIN], []),
  paused: board(letter('paused'), [PAUSED_ATTEMPT], [RESUME, CANCEL]),
  interrupted: board(letter('interrupted'), [INTERRUPTED_ATTEMPT], [RESUME, CANCEL]),
  cancelled: board(letter('cancelled'), [CANCELLED_ATTEMPT], [SEND_AGAIN], [REMOVE]),
  failed: board(letter('failed'), [FAILED_SIGN_IN, FAILED_TOO_LARGE], [TRY_AGAIN], [REMOVE]),
  failedAfterRetries: board(letter('failed'), [FAILED_AFTER_RETRIES], [TRY_AGAIN], [REMOVE]),
  sentFirst: board(letter('onYourRemarkable'), [SENT_ATTEMPT], [OPEN_IN_DOCUMENTS], [REMOVE]),
  sentAgain: board(letter('onYourRemarkable'), [FAILED_SIGN_IN, FAILED_TOO_LARGE, SENT_AGAIN], [OPEN_IN_DOCUMENTS], [REMOVE]),
  // The board shows the newest four; the two older ones are made up in the same words.
  many: board(
    REPORT_DOWNLOAD,
    [['08:40', 1], ['08:55', 2], ['09:02', 3], ['09:12', 4], ['09:30', 5], ['09:41', 6]].map(([time, number]) => siteDown(number, time)),
    [TRY_AGAIN],
    [REMOVE]
  )
}

/** Dp23's long title, on the failed board. */
const LONG_TITLE = board(
  new Download({ ...letter('failed').toObject(), name: 'Proceedings of the twelfth international conference on the typography of electronic paper, with the workshop papers' }),
  [FAILED_SIGN_IN, FAILED_TOO_LARGE],
  [TRY_AGAIN],
  [REMOVE]
)

/** The words of Dp19 and Dp20: a download on the reMarkable has no facts after its state's word. */
const SURFACE_WORDS = {
  ...DETAIL_WORDS,
  stateFacts: facts => facts.state === 'onYourRemarkable' ? null : DETAIL_WORDS.stateFacts(facts)
}

/**
 * DownloadDetail options from a board, as `DownloadDetail.optionsFor` maps it.
 *
 * @param {{ download: import('../../app/models/download.js').Download, attempts: import('../../app/models/attempt.js').Attempt[], buttons: object[] }} board
 * @param {object} [options]
 * @param {string} [options.prefix] keeps the ids apart from another copy on the same page (light and dark)
 * @param {string} [options.surface]
 * @param {import('./download_detail_controller.js').DownloadDetailWords} [options.words]
 * @returns {object} DownloadDetail options
 */
const detailOptions = ({ download, attempts, buttons }, { prefix = 'board', surface = 'manager', words = DETAIL_WORDS } = {}) =>
  DownloadDetail.optionsFor(download, attempts, { id: `${prefix}-download`, surface, words, buttons })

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
 * The popup's and the side panel's room for the pane, inside its padding: in light and dark
 * panels, from md, never wider than half the canvas.
 *
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const narrowPane = (content) => html`<div class="tw:w-[336px] tw:max-w-[calc(100vw-6rem)] tw:md:max-w-[calc(50vw-5rem)]">${content}</div>`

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
    return showcase(section({ title, description }, example(`Manager · ${options.slots.state} · ${options.slots.stateFacts}`, pane(DownloadDetail.render(options)))))
  }
})

export const Overview = {
  render: () => showcase(section({
    title: 'DownloadDetail',
    description: 'Everything about one download, on every surface: the document\'s heading, the buttons that act on it ' +
      'and its details, then the Attempts tab with one card per attempt, newest first and only the newest open.'
  }, appearances(appearance => example('Manager · failed · 2 attempts', halfPane(DownloadDetail.render(detailOptions(BOARDS.failed, { prefix: appearance })))))))
}

// The many board, so "Show 2 older attempts" can be tried; the playground takes the values as arguments of their own.
const { values: PLAYGROUND_VALUES, ...PLAYGROUND_OPTIONS } = detailOptions(BOARDS.many, { prefix: 'playground' })

export const Playground = playground(DownloadDetail, {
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

export const Buttons = {
  render: () => showcase(section({
    title: 'Buttons',
    description: 'The view passes the buttons the state allows, in its order and variants, and the pane draws them small ' +
      'in a row that wraps. Failed (Dp19): Try again, Open the link and Remove. On your reMarkable (Dp20): Open in ' +
      'Documents, Open the link and Remove, with no facts after the state\'s word. "Open the link" is a real link.'
  }, appearances(appearance => column(
    example('Popup · failed (Dp19)', narrowPane(DownloadDetail.render(detailOptions(BOARDS.failed, { prefix: `buttons-failed-${appearance}`, surface: 'popup', words: SURFACE_WORDS })))),
    example('Popup · on your reMarkable (Dp20)', narrowPane(DownloadDetail.render(detailOptions(BOARDS.sentFirst, { prefix: `buttons-sent-${appearance}`, surface: 'popup', words: SURFACE_WORDS }))))))))
}

/**
 * The Manager's split around the pane, with the Downloads list on its left.
 *
 * @param {unknown} detail what DownloadDetail.render() returns
 * @returns {import('lit-html').TemplateResult}
 */
const managerSplit = detail => html`
  <div class="tw:max-w-full tw:overflow-x-auto">
    <div class="tw:flex tw:h-[720px] tw:w-[1120px] tw:flex-col tw:border tw:border-line tw:bg-page">
      ${ListDetailLayout.render({
        slots: {
          list: List.render({
            aria: { label: 'Downloads' },
            slots: {
              items: [
                { id: 'surfaces-letter', current: true, slots: { default: 'Quarterly letter, Q3' } },
                { id: 'surfaces-report', slots: { default: 'Annual report 2025' } }
              ]
            }
          }),
          detail,
          placeholder: { slots: { visual: { values: { name: 'download-tray' } }, heading: 'Select a download', description: 'Its details and log appear here.' } }
        }
      })}
    </div>
  </div>`

export const Surfaces = {
  render: () => showcase(section({
    title: 'Surfaces',
    description: 'Where the pane goes: the popup\'s drill-in, the side panel\'s pinned "Selected" area and the ' +
      'Manager\'s detail pane. The popup and the side panel draw a medium thumbnail and an xsmall title; the ' +
      'Manager a large thumbnail and a small title.'
  }, examples(
    // The popup's drill-in is the Downloads view's: a plain box at the popup's width stands in for it.
    example('Popup · drill-in (Dp19)', html`
      <div class="tw:w-[480px] tw:max-w-[calc(100vw-6rem)] tw:border tw:border-line tw:bg-surface tw:px-5 tw:py-5">
        ${DownloadDetail.render(detailOptions(BOARDS.failed, { prefix: 'surfaces-popup', surface: 'popup', words: SURFACE_WORDS }))}
      </div>`),
    example('Side panel · pinned "Selected" area (Ds03)', html`
      <div class="tw:w-[400px] tw:max-w-[calc(100vw-6rem)] tw:border tw:border-line tw:bg-page">
        ${SidePanelPinnedArea.render({
          slots: {
            eyebrow: 'Selected',
            close: { values: { label: 'Close the download’s details' } },
            default: DownloadDetail.render(detailOptions(BOARDS.sentFirst, { prefix: 'surfaces-side-panel', surface: 'sidePanel', words: SURFACE_WORDS }))
          }
        })}
      </div>`)),
  example('Manager · detail pane (Dm01)', managerSplit(DownloadDetail.render(detailOptions(BOARDS.failed, { prefix: 'surfaces-manager' })))))
  )
}

export const Narrow = {
  render: () => showcase(section({
    title: 'Narrow',
    description: 'The pane at the side panel\'s narrowest, 280px: the buttons wrap, the title is cut after two lines ' +
      'and the attempt cards keep every word whole.'
  }, examples(
    example('280px · failed', html`<div class="tw:w-[280px]">${DownloadDetail.render(detailOptions(BOARDS.failed, { prefix: 'narrow-failed', surface: 'sidePanel', words: SURFACE_WORDS }))}</div>`),
    example('280px · a long title, cut after two lines', html`<div class="tw:w-[280px]">${DownloadDetail.render(detailOptions(LONG_TITLE, { prefix: 'narrow-long', surface: 'sidePanel', words: SURFACE_WORDS }))}</div>`),
    example('280px · running again', html`<div class="tw:w-[280px]">${DownloadDetail.render(detailOptions(BOARDS.runningAgain, { prefix: 'narrow-running', surface: 'sidePanel', words: SURFACE_WORDS }))}</div>`)
  )))
}
