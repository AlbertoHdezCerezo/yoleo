import { html } from 'lit-html'
import { Attempt } from '../../models/attempt.js'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, example, section, showcase } from '../../../../.storybook/showcase.js'
import { DownloadDetailComponent } from './download_detail_component.js'
import { Log } from '../../../lib/logging/index.js'
import { AttemptState } from '../../models/attempt_states.js'
import { Download } from '../../models/download.js'
import { DownloadConfiguration } from '../../models/download_configuration.js'

export default { title: 'Downloads/DownloadDetail', parameters: { layout: 'fullscreen' } }

// The design A′ boards ("Every status"), as the models hold them: a Download and its Attempts, with the steps the
// pipeline records and each attempt's logs, and the words and formats a view would pass.

const { QUEUED, READING, SENDING, PAUSED, CANCELLED, INTERRUPTED, FAILED, ON_YOUR_REMARKABLE } = AttemptState

const MEGABYTE = 1_000_000
const LETTER = 'Quarterly letter, Q3'
const LETTER_LINK = 'https://letters.example.org/2026/q3/quarterly-letter.pdf'
const LETTER_BYTES = 62_400_000
const REPORT = 'Annual report 2025'
const REPORT_LINK = 'https://example-corp.com/investors/annual-report-2025.pdf'

/**
 * @param {string} time `HH:MM:SS` on the boards' day
 * @returns {string} ISO 8601
 */
const at = time => `2026-12-06T${time}.000Z`

/**
 * The default configuration as an attempt keeps it.
 *
 * @param {number} megabytes its size limit
 * @returns {object} its plain data
 */
const defaultConfiguration = megabytes => new DownloadConfiguration({ kind: 'default', folderPath: '/YoLeo', sizeLimit: megabytes * MEGABYTE }).toObject()

const D50 = defaultConfiguration(50)
const D100 = defaultConfiguration(100)

/**
 * One step, as `Attempt#recordJob` records it.
 *
 * @param {string} stage
 * @param {string} state the attempt's word while in it, or the state it stopped in
 * @param {string} startedAt `HH:MM:SS`
 * @param {string | null} endedAt `HH:MM:SS`; null while the attempt is in it
 * @param {{ detail?: string, percent?: number }} [facts]
 * @returns {object} an AttemptStep
 */
const step = (stage, state, startedAt, endedAt, { detail = null, percent = null } = {}) =>
  ({ stage, state, startedAt: at(startedAt), endedAt: endedAt === null ? null : at(endedAt), detail, percent })

/**
 * One log, as the pipeline writes it: its stage in its context.
 *
 * @param {string} time `HH:MM:SS`
 * @param {string} level
 * @param {string | null} stage
 * @param {string} content
 * @returns {Log}
 */
const log = (time, level, stage, content) => new Log({ at: at(time), level, content, context: stage === null ? {} : { stage } })

/** Each board attempt's logs, oldest first, by its id: what `attempt.logs()` reads. */
const LOGS = new Map()

/**
 * @param {string} stage
 * @param {string} reason
 * @param {{ retryable?: boolean, retries?: number, details?: object }} [facts]
 * @returns {object} a job's failure, as plain data
 */
const failure = (stage, reason, { retryable = true, retries = 0, details = {} } = {}) =>
  ({ stage, reason, retryable, transient: retries > 0, retries, details })

/**
 * An attempt of the letter, or of another download, its logs kept in `LOGS`.
 *
 * @param {object} values the Attempt's values that differ from the letter's, and its `logs`
 * @returns {Attempt}
 */
const attempt = ({ downloadId = 'letter', number, folderPath = '/YoLeo', documentName = LETTER, configuration = D100, logs = [], ...values }) => {
  const id = `${downloadId}-${number}`
  LOGS.set(id, logs)
  return new Attempt({ id, downloadId, jobId: `job-${downloadId}-${number}`, accountId: 'account-fixture', number, folderPath, documentName, configuration, ...values })
}

const fetchStarted = time => log(time, 'info', 'fetch', 'fetch: started')
const fetchDone = (time, seconds) => log(time, 'info', 'fetch', `fetch: done in ${seconds} s`)
const parseLogs = (started, done) => [log(started, 'info', 'parse', 'parse: started'), log(done, 'info', 'parse', 'parse: done in 0.8 s')]

const RUNNING_FIRST = attempt({
  number: 1,
  state: READING,
  startedAt: at('11:41:02'),
  progress: { done: 23_700_000, total: LETTER_BYTES },
  steps: [step('fetch', READING, '11:41:02', null, { percent: 37 })],
  logs: [fetchStarted('11:41:02'), log('11:41:07', 'debug', 'fetch', 'fetch: progress 0.3 (18720000 of 62400000)')]
})

const RUNNING_AGAIN = attempt({
  number: 3,
  state: SENDING,
  startedAt: at('11:02:07'),
  progress: { done: 40_000_000, total: LETTER_BYTES },
  format: 'pdf',
  sizeBytes: LETTER_BYTES,
  steps: [
    step('fetch', READING, '11:02:07', '11:02:13', { percent: 100 }),
    step('parse', READING, '11:02:13', '11:02:14'),
    step('send', SENDING, '11:02:15', null, { percent: 64 })
  ],
  logs: [
    fetchStarted('11:02:07'), fetchDone('11:02:13', 6.1), ...parseLogs('11:02:13', '11:02:14'),
    log('11:02:15', 'info', 'send', 'send: started'),
    log('11:02:18', 'debug', 'send', 'send: progress 0.6 (37440000 of 62400000)')
  ]
})

const PAUSED_ATTEMPT = attempt({
  number: 1,
  state: PAUSED,
  startedAt: at('11:41:02'),
  progress: { done: 28_100_000, total: LETTER_BYTES },
  steps: [step('fetch', PAUSED, '11:41:02', '11:41:16', { percent: 45 })],
  logs: [fetchStarted('11:41:02'), log('11:41:12', 'debug', 'fetch', 'fetch: progress 0.4 (24960000 of 62400000)'), log('11:41:16', 'info', 'fetch', 'fetch: paused')]
})

// The background stopped mid-download: recovery marks it interrupted, and its step stays open.
const INTERRUPTED_ATTEMPT = attempt({
  number: 1,
  state: INTERRUPTED,
  startedAt: at('09:12:02'),
  finishedAt: at('09:12:22'),
  progress: { done: 31_000_000, total: LETTER_BYTES },
  steps: [step('fetch', READING, '09:12:02', null, { percent: 49 })],
  logs: [fetchStarted('09:12:02'), log('09:12:15', 'debug', 'fetch', 'fetch: progress 0.4 (24960000 of 62400000)')]
})

const CANCELLED_ATTEMPT = attempt({
  number: 1,
  state: CANCELLED,
  startedAt: at('11:41:02'),
  finishedAt: at('11:41:09'),
  progress: { done: 12_500_000, total: LETTER_BYTES },
  steps: [step('fetch', CANCELLED, '11:41:02', '11:41:09', { percent: 20 })],
  logs: [fetchStarted('11:41:02'), log('11:41:09', 'info', 'fetch', 'fetch: cancelled')]
})

const FAILED_TOO_LARGE = attempt({
  number: 2,
  state: FAILED,
  configuration: D50,
  startedAt: at('10:48:12'),
  finishedAt: at('10:48:13'),
  failure: failure('fetch', 'OVER_SIZE_LIMIT', { details: { size: LETTER_BYTES, limit: 50 * MEGABYTE } }),
  steps: [step('fetch', FAILED, '10:48:12', '10:48:13', { detail: 'OVER_SIZE_LIMIT' })],
  logs: [
    fetchStarted('10:48:12'),
    log('10:48:13', 'error', 'fetch', 'fetch: failed, OVER_SIZE_LIMIT (retryable) after 0 retries {"size":62400000,"limit":50000000}')
  ]
})

const FAILED_SIGN_IN = attempt({
  number: 1,
  state: FAILED,
  configuration: D50,
  startedAt: at('10:31:00'),
  finishedAt: at('10:31:04'),
  failure: failure('fetch', 'SIGN_IN_NEEDED', { details: { status: 403 } }),
  steps: [step('fetch', FAILED, '10:31:00', '10:31:04', { detail: 'SIGN_IN_NEEDED' })],
  logs: [fetchStarted('10:31:00'), log('10:31:04', 'error', 'fetch', 'fetch: failed, SIGN_IN_NEEDED (retryable) after 0 retries {"status":403}')]
})

/**
 * A send that failed after the pipeline retried it three times on its own: one
 * step, since a retry of the same stage stays in it.
 */
const FAILED_AFTER_RETRIES = attempt({
  number: 1,
  state: FAILED,
  startedAt: at('11:41:02'),
  finishedAt: at('11:42:14'),
  format: 'pdf',
  sizeBytes: LETTER_BYTES,
  failure: failure('send', 'CLOUD_UNREACHABLE', { retries: 3 }),
  steps: [
    step('fetch', READING, '11:41:02', '11:41:08', { percent: 100 }),
    step('parse', READING, '11:41:08', '11:41:09'),
    step('send', FAILED, '11:41:09', '11:42:14', { detail: 'CLOUD_UNREACHABLE', percent: 12 })
  ],
  logs: [
    fetchStarted('11:41:02'), fetchDone('11:41:08', 6.0), ...parseLogs('11:41:08', '11:41:09'),
    log('11:41:09', 'info', 'send', 'send: started'),
    ...[[1, 2, '11:41:12', '11:41:14'], [2, 5, '11:41:27', '11:41:32'], [3, 10, '11:41:57', '11:42:07']].flatMap(([retry, delay, failed, again]) => [
      log(failed, 'warn', 'send', `send: failed, CLOUD_UNREACHABLE (transient); retry ${retry} of 3 in ${delay} s {}`),
      log(again, 'info', 'send', `send: started (retry ${retry} of 3)`)
    ]),
    log('11:42:14', 'error', 'send', 'send: failed, CLOUD_UNREACHABLE (retryable) after 3 retries {}')
  ]
})

const SENT_ATTEMPT = attempt({
  number: 1,
  state: ON_YOUR_REMARKABLE,
  startedAt: at('11:02:07'),
  finishedAt: at('11:02:19'),
  progress: { done: LETTER_BYTES, total: LETTER_BYTES },
  format: 'pdf',
  sizeBytes: LETTER_BYTES,
  documentId: 'document-fixture',
  steps: [
    step('fetch', READING, '11:02:07', '11:02:13', { percent: 100 }),
    step('parse', READING, '11:02:13', '11:02:14'),
    step('send', SENDING, '11:02:15', '11:02:19', { percent: 100 })
  ],
  logs: [
    fetchStarted('11:02:07'), fetchDone('11:02:13', 6.2), ...parseLogs('11:02:13', '11:02:14'),
    log('11:02:15', 'info', 'send', 'send: started'),
    log('11:02:19', 'info', 'send', 'send: done in 4.1 s'),
    log('11:02:19', 'info', null, 'succeeded in 12.3 s')
  ]
})

/**
 * One of the annual report's attempts: the site didn't answer, after three retries.
 *
 * @param {number} number
 * @param {string} time `HH:MM` it started
 * @returns {Attempt}
 */
const siteDown = (number, time) => attempt({
  downloadId: 'report',
  number,
  state: FAILED,
  folderPath: '/YoLeo/Reports',
  documentName: REPORT,
  startedAt: at(`${time}:00`),
  finishedAt: at(`${time}:31`),
  failure: failure('fetch', 'SITE_UNREACHABLE', { retries: 3 }),
  steps: [step('fetch', FAILED, `${time}:00`, `${time}:31`, { detail: 'SITE_UNREACHABLE' })],
  logs: [
    fetchStarted(`${time}:00`),
    log(`${time}:31`, 'error', 'fetch', 'fetch: failed, SITE_UNREACHABLE (retryable) after 3 retries {}')
  ]
})

/**
 * The letter's Download.
 *
 * @param {string} state its latest attempt's
 * @returns {Download}
 */
const letter = state => new Download({ id: 'letter', link: LETTER_LINK, name: LETTER, requestedAt: at('10:30:58'), state })

/** The annual report's Download. */
const REPORT_DOWNLOAD = new Download({ id: 'report', link: REPORT_LINK, name: REPORT, folderPath: '/YoLeo/Reports', requestedAt: at('08:39:58'), state: FAILED })

/** The letter's first attempt, waiting for its turn. */
const QUEUED_ATTEMPT = attempt({ number: 1, state: QUEUED, startedAt: at('11:40:00'), steps: [] })

// The view's words and formats, in English.

/** @param {string} time ISO 8601 @returns {string} `HH:MM:SS` */
const clock = time => time.slice(11, 19)

/** @param {string} time ISO 8601 @returns {string} "Today, HH:MM" */
const today = time => `Today, ${time.slice(11, 16)}`

/**
 * @param {string} from ISO 8601
 * @param {string} to ISO 8601
 * @returns {string} "21 s", "1 min 12 s"
 */
const duration = (from, to) => {
  const seconds = Math.round((Date.parse(to) - Date.parse(from)) / 1000)
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`
}

/** @param {number} bytes @returns {string} "62.4 MB" */
const size = bytes => `${(bytes / MEGABYTE).toFixed(1)} MB`

const STAGE_NAMES = { fetch: 'Get the document', parse: 'Check the document', send: 'Send to your reMarkable' }

const REASONS = {
  OVER_SIZE_LIMIT: 'the file is too large',
  SIGN_IN_NEEDED: 'the site asks for a sign-in',
  SITE_UNREACHABLE: 'the site didn’t answer',
  CLOUD_UNREACHABLE: 'the cloud can’t be reached',
  NO_ACCOUNT: 'no reMarkable account is connected'
}

const NOT_REACHED_TITLES = { send: 'Send to your reMarkable', 'parse,send': 'Check the document, send it', 'fetch,parse,send': 'Get, check and send' }

const SUMMARY_VERBS = { reading: 'on', sending: 'on', paused: 'paused on', cancelled: 'cancelled on', interrupted: 'stopped at', failed: 'stopped at' }

/**
 * @param {object} configuration a DownloadConfiguration's plain data
 * @returns {string} "Default · up to 100 MB"
 */
const configurationName = ({ kind, site, sizeLimit }) =>
  `${kind === 'default' ? 'Default' : site} · ${sizeLimit === null ? 'no limit' : `up to ${sizeLimit / MEGABYTE} MB`}`

/** @type {import('./download_attempt_component.js').DownloadAttemptWords} */
const ATTEMPT_WORDS = {
  heading: number => `Attempt ${number}`,
  states: {
    queued: 'Queued',
    reading: 'Downloading',
    sending: 'Sending',
    paused: 'Paused',
    cancelled: 'Cancelled',
    interrupted: 'Interrupted',
    failed: 'Failed',
    onYourRemarkable: 'On your reMarkable'
  },
  showSteps: 'Show steps',
  hideSteps: 'Hide steps',
  time: ({ state, startedAt, endedAt }) => {
    if (endedAt === null) return `${today(startedAt)} · under way`
    return `${today(startedAt)} · ${duration(startedAt, endedAt)}${state === PAUSED ? ' before the pause' : ''}`
  },
  progress: ({ percent, step, steps }) => `${percent}% · step ${step} of ${steps}`,
  summary: ({ state, done, step, steps }) => {
    if (done === steps) return `All ${steps} steps done`
    if (step === 0) return 'Stopped before the first step'
    const where = `${SUMMARY_VERBS[state]} step ${step} of ${steps}`
    return done === 0 ? `${where[0].toUpperCase()}${where.slice(1)}` : `${done} done, ${where}`
  },
  stages: STAGE_NAMES,
  stepStates: { done: 'Done', paused: 'Paused', interrupted: 'Interrupted', cancelled: 'Cancelled', failed: 'Failed' },
  stepFacts: ({ step: { startedAt, endedAt, detail, percent }, state }) => {
    if (state === 'running') return [`since ${clock(startedAt)}`, percent === null ? null : `${percent}%`].filter(Boolean).join(' · ')
    if (state === INTERRUPTED) return [`started ${clock(startedAt)}`, percent === null ? null : `stopped at ${percent}%`].filter(Boolean).join(' · ')
    return [clock(endedAt), duration(startedAt, endedAt), detail === null ? null : REASONS[detail]].filter(Boolean).join(' · ')
  },
  notReachedTitle: stages => NOT_REACHED_TITLES[stages.join(',')],
  notReachedFacts: ({ count, going }) => `${count === 1 ? 'Not reached' : `${count} steps not reached`}${going ? ' yet' : ''}`,
  lineTime: clock,
  details: {
    configuration: { term: 'Configuration', value: configurationName },
    folder: { term: 'Folder' },
    stop: {
      paused: 'Paused at',
      cancelled: 'Cancelled at',
      stopped: 'Stopped at',
      value: ({ stage, reason, progress }) => {
        if (stage === null) return 'before it started'
        if (reason !== null) return `${STAGE_NAMES[stage]}: ${REASONS[reason]}`
        return progress === null ? STAGE_NAMES[stage] : `${STAGE_NAMES[stage]}: ${size(progress.done)} of ${size(progress.total)}`
      }
    },
    savedAs: {
      term: 'Saved as',
      value: ({ folderPath, documentName, format, sizeBytes }) => `${folderPath}/${documentName} · ${format.toUpperCase()}, ${size(sizeBytes)}`
    }
  }
}

/** @type {import('./download_detail_component.js').DownloadDetailWords} */
const DETAIL_WORDS = {
  nav: 'Download',
  attempts: 'Attempts',
  showOlder: count => `Show ${count} older attempts`,
  stateFacts: ({ state, attempts, folderPath }) => {
    if (state === QUEUED && attempts === 0) return '2 downloads ahead'
    if (state === ON_YOUR_REMARKABLE && attempts === 1) return folderPath
    return attempts === 1 ? 'attempt 1' : `${attempts} attempts`
  },
  details: {
    name: 'Name',
    folder: 'Folder',
    format: { term: 'Format', value: format => format.toUpperCase() },
    configuration: { term: 'Configuration', value: configurationName },
    requested: { term: 'Asked for', value: today }
  },
  empty: {
    heading: 'No attempts yet',
    description: 'It is waiting for its turn: 2 downloads are ahead of it. The first attempt and its steps show up here when it starts.'
  },
  attempt: ATTEMPT_WORDS
}

// The design A′ boards ("Every status"): a Download and its Attempts, as the models hold them.

/** Sent on the third try, after the two failures, with the same logs. */
const SENT_AGAIN = new Attempt({ ...SENT_ATTEMPT.toObject(), id: 'letter-3', number: 3 })
LOGS.set(SENT_AGAIN.id, LOGS.get(SENT_ATTEMPT.id))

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
