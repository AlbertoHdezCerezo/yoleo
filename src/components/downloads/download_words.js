import { NOT_FOUND_REASON, WRONG_STATE_REASON } from '../../app/events/downloads/downloads_updated.js'
import { UNFINISHED_REASON } from '../../app/managers/downloads/remove_manager.js'
import { NO_ACCOUNT_REASON, NOT_RETRYABLE_REASON } from '../../app/managers/downloads/restart_manager.js'
import { AttemptState } from '../../app/models/attempt_states.js'
import { INTERNAL_REASON, NO_REPLY_REASON } from '../../lib/events/index.js'
import { DurationFormat, SizeFormat, TimeFormat } from '../common/formats.js'

const { QUEUED, PAUSED, INTERRUPTED, ON_YOUR_REMARKABLE } = AttemptState

/**
 * The words the Downloads view shows a download in, until YoLeo is
 * translated: each state's word, each failure's reason, the stages' names,
 * and the words DownloadDetail and DownloadAttempt take. Times and sizes
 * follow the browser's language and time zone (CU-1, CU-2). The background
 * gives every reason as a code; these put it into words (SH-1).
 */

const TIMES = new TimeFormat()
const DURATIONS = new DurationFormat()
const SIZES = new SizeFormat()

/** Each download state's word, in its row, the pinned card and the details. */
export const STATE_WORDS = Object.freeze({
  queued: 'Queued',
  reading: 'Reading',
  sending: 'Sending',
  paused: 'Paused',
  cancelled: 'Cancelled',
  interrupted: 'Interrupted',
  failed: 'Failed',
  onYourRemarkable: 'On your reMarkable'
})

/** Why an attempt failed, by its failure's reason code, as a sentence under the row's state. */
export const FAILURE_SENTENCES = Object.freeze({
  NOT_A_DOCUMENT: 'The link is a web page, not a document.',
  UNSUPPORTED_FORMAT: 'The reMarkable can’t open this kind of file.',
  FORMAT_NOT_ACCEPTED: 'Its configuration doesn’t accept this kind of file.',
  NO_SITE_ACCESS: 'YoLeo isn’t allowed to read this website.',
  NO_CONNECTION: 'The browser is offline.',
  SITE_UNREACHABLE: 'The website didn’t answer.',
  SIGN_IN_NEEDED: 'The website asks you to sign in.',
  NOT_FOUND: 'The website has no document at this link.',
  SITE_REFUSED: 'The website refused access.',
  OVER_SIZE_LIMIT: 'The file is larger than its configuration allows.',
  TOO_LARGE: 'The file is larger than its configuration allows.',
  OVER_CLOUD_LIMIT: 'The file is larger than the reMarkable cloud accepts.',
  NO_ACCOUNT: 'No reMarkable account is connected.',
  CLOUD_UNREACHABLE: 'The reMarkable cloud didn’t answer.',
  ACCESS_LOST: 'YoLeo has lost access to your reMarkable account.',
  OTHER_ACCOUNT: 'Another reMarkable account is connected now.',
  CLOUD_REFUSED: 'The reMarkable cloud refused the document.',
  CLOUD_CHANGED: 'The reMarkable cloud changed in a way YoLeo can’t follow.'
})
export const UNKNOWN_FAILURE_SENTENCE = 'Something went wrong.'

/** Why an action on a download could not be done, by the reply's reason code (SH-1). */
export const REASON_SENTENCES = Object.freeze({
  [INTERNAL_REASON]: 'YoLeo ran into a problem. Try again.',
  [NO_REPLY_REASON]: 'YoLeo did not answer in time. Try again.',
  [NOT_FOUND_REASON]: 'That download is no longer in the list.',
  [WRONG_STATE_REASON]: 'That download has moved on since. Look at it again.',
  [NOT_RETRYABLE_REASON]: 'That download can’t be tried again.',
  [NO_ACCOUNT_REASON]: 'No reMarkable account is connected.',
  [UNFINISHED_REASON]: 'That download is still under way. Cancel it first.'
})
export const UNKNOWN_REASON_SENTENCE = 'YoLeo could not do that. Try again.'

/** The Filter menu's states, by the view's names for them (Dp06). */
export const STATE_FILTER_WORDS = Object.freeze({ inProgress: 'In progress', onYourRemarkable: 'On your reMarkable', failed: 'Failed', cancelled: 'Cancelled' })

/** The Filter menu's When choices, by the view's names for them (Dp06). */
export const PERIOD_WORDS = Object.freeze({ any: 'Any time', today: 'Today', last7Days: 'Last 7 days', last30Days: 'Last 30 days' })

/** The same reasons, short, after a step's facts in an attempt card. */
const FAILURE_WORDS = Object.freeze(Object.fromEntries(Object.entries(FAILURE_SENTENCES)
  .map(([reason, sentence]) => [reason, sentence.slice(0, 1).toLocaleLowerCase() + sentence.slice(1, -1)])))

/** Each stage the pipeline records, by its key (decided on #246: three stages). */
const STAGE_NAMES = Object.freeze({ fetch: 'Get the document', parse: 'Check the document', send: 'Send to your reMarkable' })

const NOT_REACHED_TITLES = Object.freeze({
  send: 'Send to your reMarkable',
  'parse,send': 'Check the document, send it',
  'fetch,parse,send': 'Get, check and send'
})

const SUMMARY_VERBS = Object.freeze({
  reading: 'on',
  sending: 'on',
  paused: 'paused on',
  cancelled: 'cancelled on',
  interrupted: 'stopped at',
  failed: 'stopped at'
})

/**
 * @param {object} configuration a DownloadConfiguration's plain data
 * @returns {string} "Default · up to 100 MB"
 */
const configurationName = ({ kind, site, sizeLimit }) =>
  `${kind === 'default' ? 'Default' : site} · ${sizeLimit === null ? 'no limit' : `up to ${SIZES.format(sizeLimit)}`}`

/**
 * @param {number} done
 * @param {number} total
 * @returns {string} "3.1 of 4.8 MB"
 */
export const partOf = (done, total) => `${SIZES.amount(done, total)} of ${SIZES.format(total)}`

/** @type {import('./download_attempt_controller.js').DownloadAttemptWords} */
const ATTEMPT_WORDS = {
  heading: number => `Attempt ${number}`,
  states: STATE_WORDS,
  showSteps: 'Show steps',
  hideSteps: 'Hide steps',
  time: ({ state, startedAt, endedAt }) => {
    if (endedAt === null) return `${TIMES.format(startedAt)} · under way`
    return `${TIMES.format(startedAt)} · ${DURATIONS.format(startedAt, endedAt)}${state === PAUSED ? ' before the pause' : ''}`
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
    if (state === 'running') return [`since ${TIMES.clock(startedAt)}`, percent === null ? null : `${percent}%`].filter(Boolean).join(' · ')
    if (state === INTERRUPTED) return [`started ${TIMES.clock(startedAt)}`, percent === null ? null : `stopped at ${percent}%`].filter(Boolean).join(' · ')
    const reason = detail === null ? null : FAILURE_WORDS[detail] ?? null
    return [TIMES.clock(endedAt), DURATIONS.format(startedAt, endedAt), reason].filter(Boolean).join(' · ')
  },
  notReachedTitle: stages => NOT_REACHED_TITLES[stages.join(',')],
  notReachedFacts: ({ count, going }) => `${count === 1 ? 'Not reached' : `${count} steps not reached`}${going ? ' yet' : ''}`,
  lineTime: at => TIMES.preciseClock(at),
  details: {
    configuration: { term: 'Configuration', value: configurationName },
    folder: { term: 'Folder' },
    stop: {
      paused: 'Paused at',
      cancelled: 'Cancelled at',
      stopped: 'Stopped at',
      value: ({ stage, reason, progress }) => {
        if (stage === null) return 'before it started'
        if (reason !== null) return `${STAGE_NAMES[stage]}: ${FAILURE_WORDS[reason] ?? UNKNOWN_FAILURE_SENTENCE}`
        return progress === null ? STAGE_NAMES[stage] : `${STAGE_NAMES[stage]}: ${partOf(progress.done, progress.total)}`
      }
    },
    savedAs: {
      term: 'Saved as',
      value: ({ folderPath, documentName, format, sizeBytes }) =>
        [`${folderPath}/${documentName}`, [format?.toUpperCase(), sizeBytes === null ? null : SIZES.format(sizeBytes)].filter(Boolean).join(', ')]
          .filter(Boolean).join(' · ')
    }
  }
}

/** @type {import('./download_detail_controller.js').DownloadDetailWords} */
export const DETAIL_WORDS = {
  nav: 'Download',
  attempts: 'Attempts',
  showOlder: count => `Show ${count} older attempts`,
  // on the reMarkable, the state's word stands alone (Dp20)
  stateFacts: ({ state, attempts }) => {
    if (state === ON_YOUR_REMARKABLE) return null
    if (state === QUEUED && attempts === 0) return 'waiting for its turn'
    return attempts === 1 ? '1 attempt' : `${attempts} attempts`
  },
  details: {
    name: 'Name',
    folder: 'Folder',
    format: { term: 'Format', value: format => format.toUpperCase() },
    configuration: { term: 'Configuration', value: configurationName },
    requested: { term: 'Asked for', value: at => TIMES.format(at) }
  },
  empty: {
    heading: 'No attempts yet',
    description: 'It is waiting for its turn. The first attempt and its steps show up here when it starts.'
  },
  attempt: ATTEMPT_WORDS
}
