import { BaseEvent } from '../../../lib/events/index.js'

const WEB_PROTOCOLS = Object.freeze(['https:', 'http:'])

/**
 * Asks the background what a link would send and where (UC5, DL-5):
 * `Downloads.Preview` reads the file behind it and replies with a
 * `DownloadPreviewed`. A link that is not a web address is rejected on the
 * page, with nothing sent. The link is the reader's: never logged (SE-5).
 *
 * @example
 * const reply = await Downloads.Preview.trigger(context, { link: 'https://arxiv.org/pdf/1706.03762' })
 */
export class PreviewDownload extends BaseEvent {
  static {
    this.named('downloads.preview')
    this.field('link', String, { required: true })
    this.validates('linkIsAWebAddress')
  }

  /**
   * The link, when there is one, is an absolute http or https address; a missing one is `required`'s.
   *
   * @param {import('../../../lib/declarations/validation_errors.js').ValidationErrors} errors
   */
  linkIsAWebAddress (errors) {
    // Parsed without throwing: some browsers put the link in the URL error's message (SE-5).
    if (this.link && !(URL.canParse(this.link) && WEB_PROTOCOLS.includes(new URL(this.link).protocol))) {
      errors.add('link', 'linkIsAWebAddress')
    }
  }
}
