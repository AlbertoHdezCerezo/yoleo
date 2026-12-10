import { html } from '../../../lib/ui_framework/index.js'
import { DateFormat, SizeFormat } from '../../../lib/ui_framework/components/formats.js'
import { LinkComponent } from '../../../lib/ui_framework/components/link_component.js'

/** @typedef {import('../../downloads/preview.js').PreviewRecord} PreviewRecord */

/** The checks that leave nothing to send: the reader can only read the link again, or pick another. */
const BLOCKING_KINDS = Object.freeze(['unreadable', 'offline', 'webPage', 'unsupportedFormat'])

/** What the website's answer means, for the codes readers meet most; others are named by their number. */
const STATUS_WORDS = Object.freeze({ 401: 'sign in first', 403: 'forbidden', 404: 'not found', 410: 'gone' })

/** What each format YoLeo can't send is, in words (DL-3): the ones the file parser names. */
const FORMAT_NAMES = Object.freeze({
  zip: 'ZIP archive',
  png: 'PNG image',
  jpeg: 'JPEG image',
  gif: 'GIF image',
  mobi: 'Kindle book',
  doc: 'Word document',
  rtf: 'Rich Text document'
})

const SEND_LABEL = 'Download to reMarkable'
const SEND_AGAIN_LABEL = 'Download again'

/**
 * A preview's facts and checks in words, for the parts that show them
 * (DocumentPreview, DownloadChecks, DownloadForm's button), so New download
 * and the link widget say the same thing. Sizes and days are written in the
 * user's conventions (CU-1); every danger check says why in words (SH-1).
 *
 * @example
 * const words = new PreviewWords(preview, { locale: navigator.language, openConfigurations })
 * words.facts       // ['PDF', '2.2 MB', '15 pages']
 * words.checks      // DownloadCheck options, in the preview's order
 * words.blocking    // true when nothing can be sent
 * words.submitLabel // 'Download again' after sentBefore
 */
export class PreviewWords {
  /** @type {PreviewRecord} */
  #preview
  /** @type {SizeFormat} */
  #sizes
  /** @type {DateFormat} */
  #dates
  /** @type {Intl.NumberFormat} */
  #numbers
  /** @type {unknown} */
  #openConfigurations

  /**
   * @param {PreviewRecord} preview what `DownloadPreviewed` carries
   * @param {object} options
   * @param {string} [options.locale] a BCP 47 tag; the browser's language when left out
   * @param {unknown} options.openConfigurations the `follow` action of "Change it in Configurations"
   */
  constructor (preview, { locale, openConfigurations }) {
    this.#preview = preview
    this.#sizes = new SizeFormat({ locale })
    this.#dates = new DateFormat({ locale })
    this.#numbers = new Intl.NumberFormat(locale)
    this.#openConfigurations = openConfigurations
  }

  /** @returns {string[]} the format, the size and the page count, as far as they are known */
  get facts () {
    const { format, size, pages } = this.#preview
    return [
      format && format.toUpperCase(),
      size === null ? null : this.#sizes.format(size),
      pages === null ? null : `${this.#numbers.format(pages)} ${pages === 1 ? 'page' : 'pages'}`
    ].filter(fact => fact)
  }

  /** @returns {object[]} DownloadCheck options, in the preview's order: `{ tone, slots: { title, default } }` */
  get checks () {
    return this.#preview.checks.map(check => ({ tone: this.#toneOf(check), slots: this.#wordsOf(check) }))
  }

  /** @returns {boolean} whether a check leaves nothing to send */
  get blocking () {
    return this.#preview.checks.some(({ kind }) => BLOCKING_KINDS.includes(kind))
  }

  /** @returns {string} the button's words: "Download again" once the link reached the reMarkable before (DL-6) */
  get submitLabel () {
    return this.#preview.checks.some(({ kind }) => kind === 'sentBefore') ? SEND_AGAIN_LABEL : SEND_LABEL
  }

  /**
   * @param {{ kind: string }} check
   * @returns {string} danger for a check that blocks sending, attention for one to know before
   */
  #toneOf ({ kind }) {
    return BLOCKING_KINDS.includes(kind) ? 'danger' : 'attention'
  }

  /**
   * @param {Record<string, any>} check a `PreviewCheck#toObject()`
   * @returns {{ title: string, default: unknown }} its title and its sentence
   */
  #wordsOf (check) {
    switch (check.kind) {
      case 'unreadable':
        return { title: 'Couldn’t read the document', default: `${this.#answerOf(check.status)} Check the link, or try again later.` }
      case 'offline':
        return { title: 'No internet connection', default: `YoLeo couldn’t reach ${check.site}. Check your connection, then try again.` }
      case 'webPage':
        return {
          title: 'This link opens a web page, not a document',
          default: 'YoLeo sends PDF and EPUB files. Open the page and look for a link to the document itself.'
        }
      case 'unsupportedFormat':
        return { title: 'YoLeo can’t send this format yet', default: this.#formatSentenceOf(check.format) }
      case 'overSizeLimit':
        return {
          title: check.site ? `Larger than your limit for ${check.site}` : 'Larger than your download limit',
          default: html`${this.#sizes.format(check.size)}; the limit is ${this.#sizes.format(check.limit)}. ${LinkComponent.render({
            attributes: { href: '#configurations' },
            slots: { default: 'Change it in Configurations' },
            actions: { follow: this.#openConfigurations }
          })}`
        }
      case 'overCloudLimit':
        return {
          title: 'Larger than the reMarkable cloud accepts',
          default: `${this.#sizes.format(check.size)}; the cloud takes up to ${this.#sizes.format(check.limit)}.`
        }
      case 'sentBefore':
        return { title: 'You sent this before', default: `On ${this.#dates.format(check.sentAt)}, to ${check.folderPath}.` }
      case 'plainHttp':
        return { title: 'A link without encryption', default: 'The website sends it over plain HTTP. It still works.' }
      default:
        // a kind the preview gained after these words: said plainly rather than as another kind
        return { title: 'Something to check', default: 'YoLeo found something about this document it can’t describe yet.' }
    }
  }

  /**
   * @param {number | null} status the website's HTTP status; null when it gave none
   * @returns {string} what the website answered
   */
  #answerOf (status) {
    if (status === null) return 'The website didn’t send the document.'
    const words = STATUS_WORDS[status]
    return words ? `The website answered “${words}” (${status}).` : `The website answered with an error (${status}).`
  }

  /**
   * @param {string} format the format the file's bytes show
   * @returns {string} what YoLeo sends, and what this file is
   */
  #formatSentenceOf (format) {
    const name = FORMAT_NAMES[format]
    return name ? `It sends PDF and EPUB; this is a ${name} (${format.toUpperCase()}).` : 'It sends PDF and EPUB; YoLeo doesn’t recognise this file.'
  }
}
