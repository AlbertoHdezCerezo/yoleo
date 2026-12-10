import { DocumentUrl } from '../../lib/link_scraper/document_url.js'
import { BaseModel } from '../../lib/models/index.js'
import { Attempt } from './attempt.js'
import { ATTEMPT_STATES, AttemptState, FINISHED_ATTEMPT_STATES } from './attempt_states.js'
import { DownloadStateError } from './errors.js'

const WEB_PROTOCOLS = Object.freeze(['https:', 'http:'])
const FIRST_ATTEMPT = 1
const ROOT_FOLDER_PATH = '/'

/** @returns {Date} */
const systemClock = () => new Date()

/**
 * One link the reader asked to send to the reMarkable, and the reader's
 * record of it: its name (DL-4), the folder the reader chose, when it was
 * asked for, and its attempts, each one try at it (`Attempt`). Its `state`
 * is its latest attempt's, kept the same by the attempt so a search finds
 * it. It never talks to the cloud nor creates jobs: the Downloads managers
 * do, with the worker. See docs/design/models.md#download.
 *
 * Links and names are the reader's: never logged nor put in an error
 * message (SE-5).
 *
 * @example
 * const download = await Download.start({ link: 'https://example.com/papers/attention.pdf' })
 * download.name                         // 'attention'
 * await download.attempts()             // its attempts, by number
 * await download.latestAttempt()        // attempt 1: queued, or failed with NO_ACCOUNT (DL-15)
 * await download.retry()                // attempt 2, when the latest may be tried again (SH-2)
 */
export class Download extends BaseModel {
  static {
    this.storedIn('downloads')
    this.attribute('link', String, { required: true })
    this.attribute('name', String, { required: true })
    // The folder the reader chose; null for the configuration's.
    this.attribute('folderPath', String)
    // ISO 8601.
    this.attribute('requestedAt', String, { required: true })
    // Its latest attempt's state.
    this.attribute('state', String, { required: true, in: ATTEMPT_STATES, default: AttemptState.QUEUED })
    // Its tries, by number, removed with it.
    this.hasMany('attempts', { model: () => Attempt, foreignKey: 'downloadId', order: 'number', dependent: 'destroy' })
    this.validates('linkIsAWebAddress', 'nameIsNotBlank', 'folderPathIsAbsolute')
  }

  /**
   * The name a document of `link` goes by unless the reader changes it
   * (DL-4): the last part of its path without the extension, decoded
   * (`…/papers/attention.pdf` → `attention`, `…/download?id=123` →
   * `download`), or its host when the path is empty.
   *
   * @param {string} link a web address
   * @returns {string}
   */
  static nameFor (link) {
    return new DocumentUrl(link).documentName
  }

  /**
   * Saves a download of `link` and its first attempt (UC8): queued, or
   * failed with `NO_ACCOUNT` when no account is connected, to be retried
   * after connecting (DL-15). It creates no job: the Downloads managers do.
   *
   * @param {object} options
   * @param {string} options.link the document's web address
   * @param {string | null} [options.name] the reader's name for it; `nameFor(link)` when not given
   * @param {string | null} [options.folderPath] the reader's folder; the configuration's when not given
   * @param {() => Date} [options.now] the clock, replaceable in tests
   * @returns {Promise<Download>} the download, saved with its first attempt when valid; when not, nothing is
   *   written and `errors` says why
   */
  static async start ({ link, name = null, folderPath = null, now = systemClock }) {
    const download = new Download({ link, name, folderPath, requestedAt: now().toISOString() })
    if (name === null && download.#hasAWebAddress()) download.name = Download.nameFor(link)
    if (!(await download.save())) return download

    await download.#beginAttempt(FIRST_ATTEMPT, now)
    return download
  }

  /** @returns {Promise<Download[]>} the downloads whose latest attempt is queued, reading, sending or paused */
  static async unfinished () {
    const downloads = await Download.search()
    return downloads.filter(download => !FINISHED_ATTEMPT_STATES.includes(download.state))
  }

  /** @returns {Promise<Download[]>} the downloads whose latest attempt is cancelled, interrupted, failed or on the reMarkable */
  static async finished () {
    const downloads = await Download.search()
    return downloads.filter(download => FINISHED_ATTEMPT_STATES.includes(download.state))
  }

  /**
   * The last time `link` reached the reMarkable (DL-6): of the downloads of
   * the same link whose latest attempt is on the reMarkable, the attempt
   * that finished last.
   *
   * @param {string} link a web address
   * @returns {Promise<Attempt | null>} that attempt, with when it finished (`finishedAt`) and its `folderPath`;
   *   `null` when the link never reached it
   */
  static async sentBefore (link) {
    const sent = await Download.search({ link, state: AttemptState.ON_YOUR_REMARKABLE })
    const attempts = await Promise.all(sent.map(download => download.latestAttempt()))
    return attempts.toSorted((one, other) => other.finishedAt.localeCompare(one.finishedAt)).at(0) ?? null
  }

  /** @returns {Promise<Attempt>} its latest attempt */
  async latestAttempt () {
    const attempts = await this.attempts()
    return attempts.at(-1)
  }

  /**
   * Tries it again, as a new attempt from the beginning, with the
   * configuration and account in use now (SH-2). The attempts before keep
   * their log and failure.
   *
   * @param {object} [options]
   * @param {() => Date} [options.now] the clock, replaceable in tests
   * @returns {Promise<Attempt>} the new attempt, saved
   * @throws {DownloadStateError} unless its latest attempt was cancelled, interrupted, or failed for a reason that
   *   may pass
   */
  async retry ({ now = systemClock } = {}) {
    const latest = await this.latestAttempt()
    if (!latest.retryable) throw this.#stateError('be retried')

    return this.#beginAttempt(latest.number + 1, now)
  }

  /**
   * Downloads it again, as a new attempt with the destination and name used
   * last time (UC18, UC19): one on the reMarkable may be sent again, any
   * other as `retry` allows.
   *
   * @param {object} [options]
   * @param {() => Date} [options.now] the clock, replaceable in tests
   * @returns {Promise<Attempt>} the new attempt, saved
   * @throws {DownloadStateError} as `retry` does, unless its latest attempt is on the reMarkable
   */
  async downloadAgain ({ now = systemClock } = {}) {
    const latest = await this.latestAttempt()
    if (latest.state !== AttemptState.ON_YOUR_REMARKABLE) return this.retry({ now })

    return this.#beginAttempt(latest.number + 1, now)
  }

  /**
   * Pauses its latest attempt, keeping its progress (UC9).
   *
   * @param {object} [options]
   * @param {() => Date} [options.now] the clock, replaceable in tests
   * @returns {Promise<Attempt>} that attempt, paused and saved
   * @throws {DownloadStateError} unless it is queued or reading
   */
  async pause ({ now = systemClock } = {}) {
    return this.#moveLatestAttempt(attempt => attempt.pause({ now }))
  }

  /**
   * Cancels its latest attempt (UC11); it may be tried again.
   *
   * @param {object} [options]
   * @param {() => Date} [options.now] the clock, replaceable in tests
   * @returns {Promise<Attempt>} that attempt, cancelled and saved
   * @throws {DownloadStateError} unless it is queued, reading or paused
   */
  async cancel ({ now = systemClock } = {}) {
    return this.#moveLatestAttempt(attempt => attempt.cancel({ now }))
  }

  /**
   * Resumes it (UC10): a paused attempt goes on from its progress; an
   * interrupted one ended, and as files are never kept, it starts again from
   * the beginning as a new attempt.
   *
   * @param {object} [options]
   * @param {() => Date} [options.now] the clock, replaceable in tests
   * @returns {Promise<Attempt>} the attempt that goes on: the latest, queued again, or a new one
   * @throws {DownloadStateError} unless its latest attempt is paused or interrupted
   */
  async resume ({ now = systemClock } = {}) {
    const latest = await this.latestAttempt()
    if (latest.state === AttemptState.INTERRUPTED) return this.retry({ now })

    return this.#moveLatestAttempt(attempt => attempt.resume(), latest)
  }

  /**
   * Removes it from the history, and its attempts with it (`dependent: 'destroy'`): the download first, so
   * one stopped halfway leaves attempts nothing points at, never a download without its attempts.
   *
   * @returns {Promise<void>}
   * @throws {DownloadStateError} while its latest attempt is unfinished
   */
  async destroy () {
    const latest = await this.latestAttempt()
    if (!latest.finished) throw this.#stateError('be removed')

    await super.destroy()
  }

  /**
   * The link, when there is one, is an http or https address; a missing one is `required`'s.
   *
   * @param {import('../../lib/declarations/validation_errors.js').ValidationErrors} errors
   */
  linkIsAWebAddress (errors) {
    if (this.link && !this.#hasAWebAddress()) errors.add('link', 'linkIsAWebAddress')
  }

  /**
   * The name, when there is one, has something besides spaces; a missing one is `required`'s.
   *
   * @param {import('../../lib/declarations/validation_errors.js').ValidationErrors} errors
   */
  nameIsNotBlank (errors) {
    if (this.name && this.name.trim() === '') errors.add('name', 'nameIsNotBlank')
  }

  /**
   * The reader's folder, when they chose one, starts at the top level of the reMarkable (`/`).
   *
   * @param {import('../../lib/declarations/validation_errors.js').ValidationErrors} errors
   */
  folderPathIsAbsolute (errors) {
    if (this.folderPath !== null && !this.folderPath.startsWith(ROOT_FOLDER_PATH)) errors.add('folderPath', 'folderPathIsAbsolute')
  }

  /** @returns {boolean} the link is an http or https address */
  #hasAWebAddress () {
    // Parsed without throwing: some browsers put the link in the URL error's message (SE-5).
    return URL.canParse(this.link) && WEB_PROTOCOLS.includes(new URL(this.link).protocol)
  }

  /**
   * Begins attempt `number` and keeps its state as the download's.
   *
   * @param {number} number
   * @param {() => Date} now
   * @returns {Promise<Attempt>}
   */
  async #beginAttempt (number, now) {
    const attempt = await Attempt.begin({ download: this, number, now })
    this.state = attempt.state
    await this.save()
    return attempt
  }

  /**
   * Moves its latest attempt, which saves its state on the stored download,
   * and takes that state on this one too.
   *
   * @param {(attempt: Attempt) => Promise<boolean>} move
   * @param {Attempt} [latest] its latest attempt, when already read
   * @returns {Promise<Attempt>} the attempt, moved
   */
  async #moveLatestAttempt (move, latest = null) {
    const attempt = latest ?? await this.latestAttempt()
    await move(attempt)
    this.state = attempt.state
    return attempt
  }

  /**
   * @param {string} move what the download is asked to do, for the message
   * @returns {DownloadStateError} naming the download by id and its state, never its link or name (SE-5)
   */
  #stateError (move) {
    return new DownloadStateError(`Download "${this.id}" is ${this.state}: it cannot ${move}`)
  }
}
