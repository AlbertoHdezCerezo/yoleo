/**
 * What a notice's follow-up does: opens a section (Documents, Downloads, the pairing), resumes the waiting
 * downloads, or checks the connection.
 */
export const FollowUpAction = Object.freeze({
  OPEN_DOCUMENT: 'openDocument',
  OPEN_DOWNLOAD: 'openDownload',
  RESUME: 'resume',
  CHECK_CONNECTION: 'checkConnection',
  PAIR_AGAIN: 'pairAgain'
})

/** Each notice kind's follow-up. */
const ACTIONS = Object.freeze({
  onYourRemarkable: FollowUpAction.OPEN_DOCUMENT,
  failed: FollowUpAction.OPEN_DOWNLOAD,
  downloadsWaiting: FollowUpAction.RESUME,
  connection: FollowUpAction.CHECK_CONNECTION,
  nearing50Days: FollowUpAction.OPEN_DOCUMENT,
  accessWithdrawn: FollowUpAction.PAIR_AGAIN
})

/** The section a follow-up opens, for those that open one. */
const SECTIONS = Object.freeze({
  [FollowUpAction.OPEN_DOCUMENT]: 'documents',
  [FollowUpAction.OPEN_DOWNLOAD]: 'downloads',
  [FollowUpAction.PAIR_AGAIN]: 'pairing'
})

/**
 * What a notice offers the reader to do next (UC51): open the document in
 * Documents, open the failed download, resume the waiting downloads, check
 * the connection, or pair YoLeo again. It holds its notice and works out
 * the rest from it. It is not stored: the notice is.
 *
 * A notice doesn't keep what it is about yet, so a follow-up opens a
 * section, not the download or the document in it. Its words and its icon
 * are the view's (CU-1).
 *
 * @example
 * const followUp = NoticeFollowUp.forNotice(notice)
 * if (followUp.section) this.dispatch('switch-section', { detail: { section: followUp.section } })
 */
export class NoticeFollowUp {
  /** @type {{ kind: string }} */
  #notice

  /**
   * @param {object} followUp
   * @param {{ kind: string }} followUp.notice a Notice, or its `toObject()`
   */
  constructor ({ notice }) {
    this.#notice = notice
  }

  /**
   * @param {{ kind: string }} notice a Notice, or its `toObject()`
   * @returns {NoticeFollowUp} the notice's follow-up
   */
  static forNotice (notice) {
    return new NoticeFollowUp({ notice })
  }

  /** @returns {string} what it does, one of `FollowUpAction` */
  get action () {
    return ACTIONS[this.#notice.kind]
  }

  /** @returns {string|null} the section it opens (`documents`, `downloads`, `pairing`), null when it opens none */
  get section () {
    return SECTIONS[this.action] ?? null
  }
}
