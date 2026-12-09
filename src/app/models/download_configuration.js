import { BaseModel } from '../../lib/models/index.js'
import { DefaultDownloadConfigurationError } from './errors.js'

const DEFAULT = 'default'
const SITE = 'site'

/** The formats YoLeo can send to the reMarkable, in the order the configuration editor lists them. */
export const SUPPORTED_FORMATS = Object.freeze(['pdf', 'epub'])

/** 1 MB is 1,000,000 bytes (docs/design/models.md): size limits are held in bytes and shown in megabytes. */
export const BYTES_IN_A_MEGABYTE = 1_000_000

/** Where documents go right after connecting, as CO-1 asks. */
const DEFAULT_FOLDER_PATH = '/YoLeo'

const ROOT_FOLDER_PATH = '/'
const FOLDER_SEPARATOR = '/'

// Only the leading `www.` is ignored: `arxiv.org` covers `www.arxiv.org`, not `export.arxiv.org`.
const LEADING_WWW = /^www\./

/**
 * @param {string} host a host name, in any case
 * @returns {string} the website it belongs to, as configurations name it: in lower case, without a leading `www.`
 */
const siteOf = host => host.toLowerCase().replace(LEADING_WWW, '')

/**
 * Where a download goes and what it accepts: a folder on the reMarkable, an
 * optional size limit and the formats it accepts. There is one default
 * configuration, created with CO-1's values the first time it is needed, and
 * at most one configuration per website (CO-3), both rules of its own, so a
 * save that breaks them returns false with the reason. `DownloadConfiguration.forLink(link)`
 * picks the one a download uses. It never talks to the cloud: folders are
 * found by their path each time, so no folder id is kept.
 * See docs/design/models.md#downloadconfiguration.
 *
 * Links and website names are the user's: never logged nor put in an error
 * message (SE-5).
 *
 * @example
 * const configuration = await DownloadConfiguration.forLink('https://arxiv.org/pdf/1706.03762.pdf')
 * configuration.folderPath // '/Papers' from the site's configuration, or '/YoLeo' from the default
 *
 * const site = new DownloadConfiguration({ kind: 'site', site: 'arxiv.org', folderPath: '/Papers', acceptedFormats: ['pdf'] })
 * await site.save()        // false with errors when invalid, or when arxiv.org has one already (CO-2, CO-3)
 */
export class DownloadConfiguration extends BaseModel {
  static {
    this.storedIn('downloadConfigurations')
    this.attribute('kind', String, { required: true, in: [DEFAULT, SITE] })
    // The website's host name, for a site configuration only.
    this.attribute('site', String, { normalize: siteOf })
    this.attribute('folderPath', String, { required: true })
    // In bytes; null for no limit.
    this.attribute('sizeLimit', Number)
    // null for every supported format, so it stays true when a format is added. A function, as a null
    // default would give an Array attribute its empty value, `[]`.
    this.attribute('acceptedFormats', Array, { default: () => null })
    this.validates('folderPathIsAbsolute', 'folderPathHasNoEmptyName')
    this.validates('sizeLimitIsPositive')
    this.validates('acceptedFormatsAreSupported', 'acceptedFormatsAreNotEmpty')
    this.validates('siteIsAHostName', 'siteIsRequiredForSites', 'siteOnlyForSites', 'siteIsUnique')
    this.validates('isTheOnlyDefault')
  }

  /** @type {Promise<DownloadConfiguration> | null} the lookup of the default under way, shared by every caller meanwhile */
  static #defaultLookup = null

  /**
   * The default configuration. The first time, it is created and stored with
   * CO-1's values: the folder /YoLeo, no size limit, every supported format.
   * Calls made while one is looking it up share that lookup, so downloads
   * started together never create two.
   *
   * @returns {Promise<DownloadConfiguration>}
   */
  static default () {
    DownloadConfiguration.#defaultLookup ??= DownloadConfiguration.#findOrCreateDefault()
      .finally(() => { DownloadConfiguration.#defaultLookup = null })
    return DownloadConfiguration.#defaultLookup
  }

  /** @returns {Promise<DownloadConfiguration>} */
  static async #findOrCreateDefault () {
    const [stored] = await DownloadConfiguration.search({ kind: DEFAULT })
    if (stored !== undefined) return stored

    const created = new DownloadConfiguration({ kind: DEFAULT, folderPath: DEFAULT_FOLDER_PATH })
    await created.save()
    return created
  }

  /**
   * The configuration a download of `link` uses (CO-3): its website's when
   * there is one, matched by the exact host name apart from a leading `www.`;
   * otherwise the default. A link that is not a URL has no website, so it
   * gets the default; its fetch fails later with its own reason.
   *
   * @param {string} link an absolute URL
   * @returns {Promise<DownloadConfiguration>}
   */
  static async forLink (link) {
    // Parsed without throwing: some browsers put the link in the URL error's message (SE-5).
    const site = URL.canParse(link) ? await DownloadConfiguration.forSite(new URL(link).hostname) : null
    return site ?? DownloadConfiguration.default()
  }

  /**
   * @param {string} site a host name, in any case, with or without a leading `www.`
   * @returns {Promise<DownloadConfiguration | null>} the website's configuration; `null` when it has none
   */
  static async forSite (site) {
    const [configuration] = await DownloadConfiguration.search({ kind: SITE, site: siteOf(site) })
    return configuration ?? null
  }

  /** @returns {Promise<DownloadConfiguration[]>} every website's configuration, by the website's name */
  static async sites () {
    const sites = await DownloadConfiguration.search({ kind: SITE })
    return sites.toSorted((one, other) => one.site.localeCompare(other.site))
  }

  /**
   * Deletes a website's configuration: its documents follow the default from
   * then on (CO-5).
   *
   * @returns {Promise<void>}
   * @throws {DefaultDownloadConfigurationError} for the default, which is never deleted
   */
  async destroy () {
    if (this.kind === DEFAULT) throw new DefaultDownloadConfigurationError('The default download configuration cannot be destroyed')
    await super.destroy()
  }

  /**
   * `/` starts the path: folders are named from the top level of the reMarkable. A missing path is `required`'s.
   *
   * @param {import('../../lib/declarations/validation_errors.js').ValidationErrors} errors
   */
  folderPathIsAbsolute (errors) {
    if (this.folderPath && !this.folderPath.startsWith(ROOT_FOLDER_PATH)) errors.add('folderPath', 'folderPathIsAbsolute')
  }

  /**
   * No folder in the path is nameless (`/YoLeo//Papers`, `/YoLeo/`); `/` alone is the top level. A missing path is
   * `required`'s.
   *
   * @param {import('../../lib/declarations/validation_errors.js').ValidationErrors} errors
   */
  folderPathHasNoEmptyName (errors) {
    if (!this.folderPath || this.folderPath === ROOT_FOLDER_PATH) return
    if (this.folderPath.slice(1).split(FOLDER_SEPARATOR).includes('')) errors.add('folderPath', 'folderPathHasNoEmptyName')
  }

  /**
   * The size limit is a whole number of bytes above 0, or there is none.
   *
   * @param {import('../../lib/declarations/validation_errors.js').ValidationErrors} errors
   */
  sizeLimitIsPositive (errors) {
    if (this.sizeLimit !== null && !(Number.isInteger(this.sizeLimit) && this.sizeLimit > 0)) errors.add('sizeLimit', 'sizeLimitIsPositive')
  }

  /**
   * Every format accepted is one YoLeo supports, or every one is accepted.
   *
   * @param {import('../../lib/declarations/validation_errors.js').ValidationErrors} errors
   */
  acceptedFormatsAreSupported (errors) {
    if (this.acceptedFormats !== null && !this.acceptedFormats.every(format => SUPPORTED_FORMATS.includes(format))) {
      errors.add('acceptedFormats', 'acceptedFormatsAreSupported')
    }
  }

  /**
   * At least one format is accepted.
   *
   * @param {import('../../lib/declarations/validation_errors.js').ValidationErrors} errors
   */
  acceptedFormatsAreNotEmpty (errors) {
    if (this.acceptedFormats !== null && this.acceptedFormats.length === 0) errors.add('acceptedFormats', 'acceptedFormatsAreNotEmpty')
  }

  /**
   * The website, when there is one, is a bare host name (`arxiv.org`), not a link, a path or a port.
   *
   * @param {import('../../lib/declarations/validation_errors.js').ValidationErrors} errors
   */
  siteIsAHostName (errors) {
    if (!this.site) return

    const address = `https://${this.site}`
    if (!(URL.canParse(address) && new URL(address).hostname === this.site)) errors.add('site', 'siteIsAHostName')
  }

  /**
   * A site configuration names its website.
   *
   * @param {import('../../lib/declarations/validation_errors.js').ValidationErrors} errors
   */
  siteIsRequiredForSites (errors) {
    if (this.kind === SITE && !this.site) errors.add('site', 'siteIsRequiredForSites')
  }

  /**
   * Only a site configuration names a website: the default covers every other one.
   *
   * @param {import('../../lib/declarations/validation_errors.js').ValidationErrors} errors
   */
  siteOnlyForSites (errors) {
    if (this.kind !== SITE && this.site) errors.add('site', 'siteOnlyForSites')
  }

  /**
   * No other configuration is stored for the same website (CO-3).
   *
   * @param {import('../../lib/declarations/validation_errors.js').ValidationErrors} errors
   * @returns {Promise<void>}
   */
  async siteIsUnique (errors) {
    if (this.kind !== SITE || !this.site) return
    if (await this.#anotherIsStored({ kind: SITE, site: this.site })) errors.add('site', 'siteIsUnique')
  }

  /**
   * No other default is stored: there is only one (CO-1).
   *
   * @param {import('../../lib/declarations/validation_errors.js').ValidationErrors} errors
   * @returns {Promise<void>}
   */
  async isTheOnlyDefault (errors) {
    if (this.kind === DEFAULT && await this.#anotherIsStored({ kind: DEFAULT })) errors.add(null, 'isTheOnlyDefault')
  }

  /**
   * @param {Record<string, unknown>} conditions
   * @returns {Promise<boolean>} whether a stored configuration other than this one matches them
   */
  async #anotherIsStored (conditions) {
    const matching = await DownloadConfiguration.search(conditions)
    return matching.some(configuration => configuration.id !== this.id)
  }
}
