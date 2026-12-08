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
    this.validates('linkIsAWebAddress', { field: 'link' })
  }

  /** @returns {boolean} the link is an absolute http or https address */
  linkIsAWebAddress () {
    // Parsed without throwing: some browsers put the link in the URL error's message (SE-5).
    return URL.canParse(this.link) && WEB_PROTOCOLS.includes(new URL(this.link).protocol)
  }
}
