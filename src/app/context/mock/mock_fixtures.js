import { DocumentLink } from '../../../lib/link_scraper/document_link.js'
import { DocumentUrl } from '../../../lib/link_scraper/document_url.js'
import { BaseApi } from '../../../lib/remarkable_cloud/base_api/base_api.js'
import { Account } from '../../models/account.js'
import { Attempt } from '../../models/attempt.js'
import { AttemptState } from '../../models/attempt_states.js'
import { Download } from '../../models/download.js'
import { DownloadConfiguration } from '../../models/download_configuration.js'
import { Notice } from '../../models/notice.js'
import { ContextError } from '../errors.js'

const { QUEUED, READING, SENDING, PAUSED, CANCELLED, INTERRUPTED, FAILED, ON_YOUR_REMARKABLE } = AttemptState

/** The default configuration's folder, as CO-1 asks. */
const DEFAULT_FOLDER_PATH = '/YoLeo'

const MEGABYTE = 1_000_000

/** When the sample account connected, and the day the sample downloads were asked for. */
const CONNECTED_AT = '2026-11-02T09:30:00.000Z'
const DAY = '2026-12-01'

/**
 * @param {string} day `YYYY-MM-DD`
 * @param {string} time `HH:MM`
 * @returns {string} ISO 8601
 */
const on = (day, time) => `${day}T${time}:00.000Z`

/**
 * @param {string} time `HH:MM` on the sample day
 * @returns {string} ISO 8601
 */
const at = time => on(DAY, time)

/**
 * @param {object} options
 * @param {string} options.stage
 * @param {string} options.state the attempt's word while in it
 * @param {string} options.from `HH:MM`
 * @param {string | null} [options.to] `HH:MM`; null while the attempt is in it
 * @param {number | null} [options.percent]
 * @param {string | null} [options.detail] the failure's reason when it failed in it
 * @returns {import('../../models/attempt.js').AttemptStep}
 */
const step = ({ stage, state, from, to = null, percent = null, detail = null }) =>
  ({ stage, state, startedAt: at(from), endedAt: to === null ? null : at(to), detail, percent })

/**
 * A download the reader asked for, and its attempts, as the vault keeps
 * them: built in memory, linked to each other and saved by `save`.
 */
export class DownloadFixture {
  /** @type {Download} */
  #download
  /** @type {Attempt[]} */
  #attempts

  /**
   * @param {object} options
   * @param {Download} options.download not saved yet
   * @param {Attempt[]} options.attempts its attempts, by number, not saved yet
   */
  constructor ({ download, attempts }) {
    this.#download = download
    this.#attempts = attempts
  }

  /** @returns {Download} */
  get download () {
    return this.#download
  }

  /** @returns {Attempt[]} by number */
  get attempts () {
    return this.#attempts
  }

  /**
   * Saves the download, then its attempts, pointing at it, at the account
   * and with the configuration they were tried with.
   *
   * @param {object} options
   * @param {Account | null} options.account saved; null when none is connected
   * @param {DownloadConfiguration} options.configuration saved
   * @returns {Promise<void>}
   * @throws {ContextError} when one does not validate: a bug in the fixture
   */
  async save ({ account, configuration }) {
    await saved(this.#download)
    await Promise.all(this.#attempts.map(attempt => {
      attempt.downloadId = this.#download.id
      attempt.accountId = account?.id ?? null
      attempt.configuration = configuration.toObject()
      return saved(attempt)
    }))
  }
}

/**
 * @param {object} options
 * @param {string} options.link
 * @param {string} options.name
 * @param {string | null} [options.folderPath] the reader's folder; null for the configuration's
 * @param {string} options.requestedAt `HH:MM`
 * @param {Record<string, unknown>} options.attempt its one attempt's values, `state` included
 * @returns {DownloadFixture}
 */
const downloadFixture = ({ link, name, folderPath = null, requestedAt, attempt }) => new DownloadFixture({
  download: new Download({ link, name, folderPath, requestedAt: at(requestedAt), state: attempt.state }),
  attempts: [new Attempt({
    number: 1,
    folderPath: folderPath ?? DEFAULT_FOLDER_PATH,
    documentName: name,
    startedAt: at(requestedAt),
    ...attempt
  })]
})

/** @returns {DownloadFixture[]} one download in each state an attempt can be in, newest first */
const sampleDownloads = () => [
  downloadFixture({
    link: 'https://letters.example/2026/q3.pdf',
    name: 'Quarterly letter, Q3',
    requestedAt: '11:50',
    attempt: {
      state: READING,
      progress: { done: 1_920_000, total: 4_800_000 },
      steps: [step({ stage: 'fetch', state: READING, from: '11:50', percent: 40 })]
    }
  }),
  downloadFixture({
    link: 'https://botany.example/guides/mosses.epub',
    name: 'A field guide to mosses',
    folderPath: '/Books',
    requestedAt: '11:40',
    attempt: {
      state: SENDING,
      format: 'epub',
      sizeBytes: 2_300_000,
      steps: [
        step({ stage: 'fetch', state: READING, from: '11:40', to: '11:41', percent: 100 }),
        step({ stage: 'parse', state: READING, from: '11:41', to: '11:41', percent: 100 }),
        step({ stage: 'send', state: SENDING, from: '11:41', percent: 60 })
      ]
    }
  }),
  downloadFixture({
    link: 'https://lectures.example/ds/notes.pdf',
    name: 'Notes on distributed systems',
    folderPath: '/Courses',
    requestedAt: '11:30',
    attempt: { state: QUEUED }
  }),
  downloadFixture({
    link: 'https://company.example/investors/annual-report-2025.pdf',
    name: 'Annual report 2025',
    requestedAt: '11:00',
    attempt: {
      state: PAUSED,
      progress: { done: 7_400_000, total: 18_500_000 },
      steps: [step({ stage: 'fetch', state: PAUSED, from: '11:00', to: '11:03', percent: 40 })]
    }
  }),
  downloadFixture({
    link: 'https://conference.example/programme.pdf',
    name: 'Conference programme',
    requestedAt: '10:30',
    attempt: {
      state: CANCELLED,
      steps: [step({ stage: 'fetch', state: CANCELLED, from: '10:30', to: '10:31', percent: 10 })],
      finishedAt: at('10:31')
    }
  }),
  downloadFixture({
    link: 'https://magazine.example/long-essay.epub',
    name: 'The long essay',
    folderPath: '/Reading',
    requestedAt: '10:00',
    attempt: {
      state: INTERRUPTED,
      steps: [step({ stage: 'fetch', state: READING, from: '10:00', percent: 70 })],
      finishedAt: at('10:05')
    }
  }),
  downloadFixture({
    link: 'https://council.example/minutes/october.pdf',
    name: 'Board minutes, October',
    requestedAt: '09:30',
    attempt: {
      state: FAILED,
      format: 'pdf',
      sizeBytes: 64 * MEGABYTE,
      failure: { stage: 'parse', reason: 'TOO_LARGE', retryable: true, transient: false, retries: 0, details: { size: 64 * MEGABYTE, limit: 50 * MEGABYTE } },
      steps: [
        step({ stage: 'fetch', state: READING, from: '09:30', to: '09:32', percent: 100 }),
        step({ stage: 'parse', state: FAILED, from: '09:32', to: '09:32', detail: 'TOO_LARGE' })
      ],
      finishedAt: at('09:32')
    }
  }),
  downloadFixture({
    link: 'https://kitchen.example/winter-recipes.pdf',
    name: 'Recipes for the winter',
    folderPath: '/Cooking',
    requestedAt: '09:00',
    attempt: {
      state: ON_YOUR_REMARKABLE,
      format: 'pdf',
      sizeBytes: 3_100_000,
      documentId: 'remarkable-document-fixture',
      steps: [
        step({ stage: 'fetch', state: READING, from: '09:00', to: '09:01', percent: 100 }),
        step({ stage: 'parse', state: READING, from: '09:01', to: '09:01', percent: 100 }),
        step({ stage: 'send', state: SENDING, from: '09:01', to: '09:02', percent: 100 })
      ],
      finishedAt: at('09:02')
    }
  })
]

/** @returns {DownloadConfiguration[]} the default, then two websites', by name, as `Configurations.List` lists them */
const sampleConfigurations = () => [
  new DownloadConfiguration({ kind: 'default', folderPath: DEFAULT_FOLDER_PATH }),
  new DownloadConfiguration({ kind: 'site', site: 'books.example', folderPath: '/Books', sizeLimit: 20 * MEGABYTE }),
  new DownloadConfiguration({ kind: 'site', site: 'papers.example', folderPath: '/Papers', acceptedFormats: ['pdf'] })
]

/** @returns {Notice[]} one notice of each kind, newest first, the first four unread (Nm01) */
const sampleNotices = () => [
  new Notice({
    kind: 'failed',
    title: 'Couldn’t send “Board minutes, October”',
    message: 'It is 64 MB, more than the 50 MB this website’s downloads may be.',
    at: at('09:32')
  }),
  new Notice({
    kind: 'onYourRemarkable',
    title: '“Recipes for the winter” is on your reMarkable',
    message: 'It is in /Cooking.',
    at: at('09:02')
  }),
  new Notice({
    kind: 'downloadsWaiting',
    title: '2 downloads are waiting',
    message: 'They stopped when the browser closed. Resume them to send them to your reMarkable.',
    at: at('08:00')
  }),
  new Notice({
    kind: 'connection',
    title: 'The reMarkable cloud couldn’t be reached',
    message: 'Downloads were read and waited until the connection was back, 12 minutes later.',
    at: on('2026-11-30', '18:30')
  }),
  new Notice({
    kind: 'nearing50Days',
    title: '“Annual report 2024” is nearing 50 days',
    message: 'It has not been opened for 46 days. The reMarkable cloud may remove it after 50.',
    at: on('2026-11-30', '09:00'),
    read: true
  }),
  new Notice({
    kind: 'accessWithdrawn',
    title: 'YoLeo can no longer reach your reMarkable',
    message: 'This browser was removed from your reMarkable account. Pair again to send downloads.',
    at: on('2026-11-28', '08:00'),
    read: true
  })
]

/** The paper on the sample page, and the other links whose preview the fixtures hold, by what they show. */
export const SampleLinks = Object.freeze({
  PAPER: 'https://arxiv.org/pdf/1706.03762v7',
  SUPPLEMENTARY: 'https://arxiv.org/src/1706.03762v7/anc/supplementary.pdf',
  SLIDES: 'https://arxiv.org/slides/1706.03762v7-talk.pdf',
  UNREADABLE: 'https://journal.example/articles/missing.pdf',
  OFFLINE: 'https://journal.example/articles/offline.pdf',
  WEB_PAGE: 'https://blog.example/2026/reading-list',
  UNSUPPORTED_FORMAT: 'https://council.example/minutes/october.doc',
  OVER_SIZE_LIMIT: 'https://books.example/atlas-of-rivers.pdf',
  OVER_CLOUD_LIMIT: 'https://maps.example/scans/coastline.pdf',
  SENT_BEFORE: 'https://kitchen.example/winter-recipes.pdf',
  PLAIN_HTTP: 'http://archive.example/papers/old-survey.pdf',
  SEVERAL: 'http://books.example/collected-letters.pdf',
  LONG_TEXTS: 'https://proceedings.example/volumes/2026/twelfth-international-workshop-on-the-history-of-typography-and-the-printed-book-volume-two.pdf'
})

/** @returns {DocumentLink[]} what the sample page links to, in page order */
const samplePageLinks = () => [
  new DocumentLink({ url: SampleLinks.PAPER, format: 'pdf', text: 'Attention Is All You Need' }),
  new DocumentLink({ url: SampleLinks.SUPPLEMENTARY, format: 'pdf', text: 'Supplementary material' }),
  new DocumentLink({ url: SampleLinks.SLIDES, format: 'pdf', text: 'Slides from the talk' })
]

/**
 * @param {string} url
 * @param {Partial<import('../../downloads/preview.js').PreviewRecord>} [record] what differs from a ready PDF
 * @returns {import('../../downloads/preview.js').PreviewRecord} as `DownloadPreviewed` carries it
 */
const preview = (url, record = {}) => ({
  url,
  site: new DocumentUrl(url).hostname,
  format: 'pdf',
  title: null,
  fileName: null,
  author: null,
  size: 2_200_000,
  pages: null,
  name: new DocumentUrl(url).documentName,
  folderPath: DEFAULT_FOLDER_PATH,
  checks: [],
  ...record
})

const SENT_ON = { sentAt: at('09:02'), folderPath: '/Cooking' }

/** @returns {Record<string, import('../../downloads/preview.js').PreviewRecord>} by URL: one ready, one for each check, several, long texts */
const samplePreviews = () => Object.fromEntries([
  preview(SampleLinks.PAPER, {
    title: 'Attention Is All You Need',
    fileName: '1706.03762v7.pdf',
    author: 'Vaswani et al.',
    pages: 15,
    name: 'Attention Is All You Need'
  }),
  preview(SampleLinks.UNREADABLE, { format: null, size: null, checks: [{ kind: 'unreadable', status: 404 }] }),
  preview(SampleLinks.OFFLINE, { format: null, size: null, checks: [{ kind: 'offline', site: 'journal.example' }] }),
  preview(SampleLinks.WEB_PAGE, { format: 'html', size: 48_000, checks: [{ kind: 'webPage' }] }),
  preview(SampleLinks.UNSUPPORTED_FORMAT, { format: 'doc', size: 310_000, checks: [{ kind: 'unsupportedFormat', format: 'doc' }] }),
  preview(SampleLinks.OVER_SIZE_LIMIT, {
    size: 48 * MEGABYTE,
    folderPath: '/Books',
    checks: [{ kind: 'overSizeLimit', size: 48 * MEGABYTE, limit: 20 * MEGABYTE, site: 'books.example' }]
  }),
  preview(SampleLinks.OVER_CLOUD_LIMIT, { size: 140 * MEGABYTE, checks: [{ kind: 'overCloudLimit', size: 140 * MEGABYTE, limit: 100 * MEGABYTE }] }),
  preview(SampleLinks.SENT_BEFORE, { size: 3_100_000, folderPath: '/Cooking', checks: [{ kind: 'sentBefore', ...SENT_ON }] }),
  preview(SampleLinks.PLAIN_HTTP, { checks: [{ kind: 'plainHttp' }] }),
  preview(SampleLinks.SEVERAL, {
    size: 26 * MEGABYTE,
    folderPath: '/Books',
    checks: [
      { kind: 'overSizeLimit', size: 26 * MEGABYTE, limit: 20 * MEGABYTE, site: 'books.example' },
      { kind: 'sentBefore', sentAt: at('08:15'), folderPath: '/Books' },
      { kind: 'plainHttp' }
    ]
  }),
  preview(SampleLinks.LONG_TEXTS, {
    title: 'Proceedings of the twelfth international workshop on the history of typography and the printed book, volume two: ' +
      'type specimens, foundries and the trade in letters across northern Europe',
    pages: 1_284,
    size: 87_400_000,
    name: 'Proceedings of the twelfth international workshop on the history of typography and the printed book, volume two',
    folderPath: '/Reading/Conferences/History of typography/Proceedings'
  })
].map(record => [record.url, record]))

/** @returns {BaseApi.Folder[]} My files › Books, Papers, YoLeo › Papers, as the cloud lists them */
const sampleFolders = () => [
  new BaseApi.Folder({ id: 'folder-books', name: 'Books', parentId: null }),
  new BaseApi.Folder({ id: 'folder-papers', name: 'Papers', parentId: null }),
  new BaseApi.Folder({ id: 'folder-yoleo', name: 'YoLeo', parentId: null }),
  new BaseApi.Folder({ id: 'folder-yoleo-papers', name: 'Papers', parentId: 'folder-yoleo' }),
  new BaseApi.Folder({ id: 'folder-cooking', name: 'Cooking', parentId: null })
]

/**
 * @param {import('../../../lib/models/index.js').BaseModel} model
 * @returns {Promise<void>}
 * @throws {ContextError} when it does not validate: a bug in the fixture
 */
async function saved (model) {
  if (await model.save()) return

  const rules = model.errors.map(({ field, rule }) => `${field}: ${rule}`).join(', ')
  throw new ContextError(`A ${model.constructor.name} fixture does not validate (${rules})`)
}

/**
 * The sample data a story's vault is seeded with, as the models the page
 * managers return: the reader's downloads with their attempts, the account,
 * the download configurations and the notices. Each is built in memory and saved by
 * `save`, through the models, so a story reads them as the extension does.
 * It also holds what is never stored, for a story's answers to give: the
 * links on the reader's page, the previews of links, and the cloud's
 * folders. No fixture holds a token, a cookie or a pairing code (SE-5).
 *
 * @example
 * const fixtures = MockFixtures.sample()
 * fixtures.account = MockFixtures.accessLostAccount() // the access lost case (PA-5)
 * fixtures.downloads = []                              // no downloads yet
 */
export class MockFixtures {
  /** @type {Account | null} */
  #account
  /** @type {DownloadConfiguration[]} */
  #configurations
  /** @type {DownloadFixture[]} */
  #downloads
  /** @type {Notice[]} */
  #notices

  /** @type {DocumentLink[]} */
  #pageLinks = samplePageLinks()
  /** @type {Record<string, import('../../downloads/preview.js').PreviewRecord>} */
  #previews = samplePreviews()
  /** @type {BaseApi.Folder[]} */
  #folders = sampleFolders()

  /**
   * @returns {MockFixtures} one download in each state, a connected account, the default and two websites'
   *   configurations, one notice of each kind; three documents on the page, a preview for each check, and five folders
   */
  static sample () {
    return new MockFixtures({
      account: MockFixtures.connectedAccount(),
      configurations: sampleConfigurations(),
      downloads: sampleDownloads(),
      notices: sampleNotices()
    })
  }

  /** @returns {Account} the account YoLeo is connected to */
  static connectedAccount () {
    return new Account({ cloudAccountId: 'cloud-account-fixture', status: 'connected', connectedAt: CONNECTED_AT })
  }

  /** @returns {Account} the account whose access reMarkable withdrew (PA-5), waiting to be cleared */
  static accessLostAccount () {
    const account = MockFixtures.connectedAccount()
    account.status = 'accessLost'
    account.accessLostAt = at('08:00')
    account.accessLostReason = 'signed-out'
    return account
  }

  /**
   * @param {object} options
   * @param {Account | null} options.account
   * @param {DownloadConfiguration[]} options.configurations the default first
   * @param {DownloadFixture[]} options.downloads
   * @param {Notice[]} [options.notices] newest first; none unless given
   */
  constructor ({ account, configurations, downloads, notices = [] }) {
    this.#account = account
    this.#configurations = configurations
    this.#downloads = downloads
    this.#notices = notices
  }

  /** @returns {Account | null} the account in use; null for none */
  get account () {
    return this.#account
  }

  /** @param {Account | null} account */
  set account (account) {
    this.#account = account
  }

  /** @returns {DownloadConfiguration[]} the default first */
  get configurations () {
    return this.#configurations
  }

  /** @param {DownloadConfiguration[]} configurations the default first, if any */
  set configurations (configurations) {
    this.#configurations = configurations
  }

  /** @returns {DownloadFixture[]} newest first */
  get downloads () {
    return this.#downloads
  }

  /** @param {DownloadFixture[]} downloads */
  set downloads (downloads) {
    this.#downloads = downloads
  }

  /** @returns {Notice[]} newest first */
  get notices () {
    return this.#notices
  }

  /** @param {Notice[]} notices */
  set notices (notices) {
    this.#notices = notices
  }

  /** @returns {DocumentLink[]} the documents the reader's page links to, in page order; never stored */
  get pageLinks () {
    return this.#pageLinks
  }

  /** @returns {Record<string, import('../../downloads/preview.js').PreviewRecord>} previews by URL; never stored */
  get previews () {
    return this.#previews
  }

  /** @returns {BaseApi.Folder[]} the cloud's folders, each with its parent's id; never stored */
  get folders () {
    return this.#folders
  }

  /**
   * Saves every fixture in the vault `BaseModel.useDatabase` set: the
   * account, the configurations, then each download with its attempts,
   * tried with the default configuration, then the notices.
   *
   * @returns {Promise<void>}
   * @throws {ContextError} when a fixture does not validate
   */
  async save () {
    if (this.#account !== null) await saved(this.#account)
    // One after another: a configuration's rules (one default, one per website) read the ones saved before it.
    await this.#configurations.reduce((previous, configuration) => previous.then(() => saved(configuration)), Promise.resolve())

    const configuration = this.#configurations.find(({ kind }) => kind === 'default') ?? await DownloadConfiguration.default()
    await Promise.all(this.#downloads.map(download => download.save({ account: this.#account, configuration })))
    await Promise.all(this.#notices.map(saved))
  }
}
