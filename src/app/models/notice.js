import { BaseModel } from '../../lib/models/index.js'

/**
 * What a notice can be about (UC51): a document on the reMarkable, a
 * download that failed, downloads waiting to be resumed, the cloud out of
 * reach, a document nearing 50 days, and the access reMarkable withdrew.
 */
export const NOTICE_KINDS = Object.freeze(['onYourRemarkable', 'failed', 'downloadsWaiting', 'connection', 'nearing50Days', 'accessWithdrawn'])

/**
 * Something YoLeo tells the reader about: what happened while they were
 * away, recorded by the background as the work ends, and read in the pages
 * (UC51 – UC54). It has its words, when it happened, and whether it was
 * read. What it is about (a download, a document, …) comes later, as one
 * association for every kind.
 * The background records it, and saving it publishes
 * `Notice.Events.NoticeCreated` to the open pages, which show it on top;
 * the pages list it, mark it read and remove it themselves. See
 * docs/design/models.md#notice.
 *
 * Its title and message may hold a document's name: never logged (SE-5).
 *
 * @example
 * const notices = await Notice.newestFirst()
 * await notices[0].markRead()
 */
export class Notice extends BaseModel {
  static {
    this.storedIn('notices')
    this.attribute('kind', String, { required: true, in: NOTICE_KINDS })
    this.attribute('title', String, { required: true })
    // What happened, in full.
    this.attribute('message', String, { required: true })
    // ISO 8601: when it happened.
    this.attribute('at', String, { required: true })
    this.attribute('read', Boolean, { default: false })

    // the open pages show a new notice on top (UC51); marking one read or removing it tells nobody
    this.publishes('NoticeCreated', { after: 'create' })
  }

  /** @returns {Promise<Notice[]>} every notice, newest first (UC51) */
  static async newestFirst () {
    const notices = await Notice.search()
    return notices.sort((one, other) => other.at.localeCompare(one.at))
  }

  /**
   * Marks it read (UC53).
   *
   * @returns {Promise<boolean>} whether it was valid and saved
   */
  async markRead () {
    this.read = true
    return this.save()
  }
}
