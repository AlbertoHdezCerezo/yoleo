import { BaseEvent } from '../../../lib/events/index.js'

const WEB_PROTOCOLS = Object.freeze(['https:', 'http:'])

/**
 * Asks the background to send a link to the reMarkable (UC8): with the name
 * and folder the reader chose (UC7), and the two folder flags, which save
 * the folder into the site's configuration (`folderForSite`) or the
 * default's (`folderAsDefault`, DL-9). A link that is not a web address is
 * rejected on the page, with nothing sent. The link and the name are the
 * reader's: never logged (SE-5).
 *
 * @example
 * const reply = await Downloads.Start.trigger(context, { link, name: 'Attention', folderPath: '/Papers', folderForSite: true })
 */
export class StartDownload extends BaseEvent {
  static {
    this.named('downloads.start')
    this.field('link', String, { required: true })
    this.field('name', String)
    // null for the folder the configuration in use proposes
    this.field('folderPath', String)
    this.field('folderForSite', Boolean, { default: false })
    this.field('folderAsDefault', Boolean, { default: false })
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
