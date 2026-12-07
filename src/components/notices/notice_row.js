import Button from '../common/button_controller.js'
import StateLabel from '../common/state_label.js'
import { ArgumentError, describe } from '../../lib/ui_framework/errors.js'

/**
 * One notice as a row of the Notices list, on every surface: the title,
 * bold on white with a small ink square while unread; the kind and the time
 * in the kind's tone; the notice's sentence; one follow-up button under it;
 * "Mark as read" while unread, then More.
 *
 * It is not a component: a List's `items` take only ListItem options, so it
 * gives a ListItem its options, as StateLabel gives a ListItemDescription
 * its own. Every word and method comes from the view (CU-1, CU-2).
 *
 * @example
 * Common.List.render({
 *   aria: { label: 'Notices' },
 *   selecting: this.selecting,
 *   slots: {
 *     items: [NoticeRow.forNotice('failed').itemWith({
 *       id: 'notice-7',
 *       title: 'Couldn’t send “Quarterly letter, Q3”',
 *       word: 'Failed',
 *       time: 'Today, 10:48',
 *       sentence: 'The website refused access (403).',
 *       unread: 'Unread',
 *       selectLabel: 'Select Couldn’t send “Quarterly letter, Q3”',
 *       follow: { label: 'Open the download', press: this.boundMethodToChildComponent('follow') },
 *       actions: { markAsRead: { label: 'Mark as read', press: this.boundMethodToChildComponent('markAsRead') } },
 *       menu: { label: 'More actions', groups: this.rowMenuGroups(notice) },
 *       select: this.boundMethodToChildComponent('toggleSelection'),   // event.detail.selected
 *       open: this.boundMethodToChildComponent('showDetails')
 *     })]
 *   }
 * })
 */
export default class NoticeRow {
  /** @type {StateLabel} */
  #label
  /** @type {string|null} */
  #followIconName

  /**
   * @param {object} row
   * @param {StateLabel} row.label how the kind looks at the start of its line
   * @param {string|null} row.followIconName the follow-up button's icon, null for none
   */
  constructor ({ label, followIconName }) {
    this.#label = label
    this.#followIconName = followIconName
  }

  /**
   * The row of a notice of that kind.
   *
   * @param {string} kind one of `onYourRemarkable`, `failed`, `downloadsWaiting`, `connection`, `nearing50Days`,
   *   `accessWithdrawn`
   * @returns {NoticeRow}
   * @throws {ArgumentError} when notices have no such kind
   */
  static forNotice (kind) {
    if (!Object.hasOwn(NOTICE_ROWS, kind)) {
      throw new ArgumentError({ message: `NoticeRow: no notice kind ${describe(kind)}`, kind })
    }
    return NOTICE_ROWS[kind]
  }

  /**
   * The ListItem options of one notice, for a List's `items`. The row is
   * always interactive: its title opens the notice's details.
   *
   * @param {object} notice
   * @param {string} notice.id the row's id; its buttons and menu are described by `${id}-title`
   * @param {unknown} notice.title
   * @param {unknown} notice.word the kind's word, translated
   * @param {unknown} notice.time when it happened, formatted
   * @param {unknown} notice.sentence what happened, which wraps
   * @param {string} [notice.unread] the word screen readers hear for the unread square; '' for a read notice
   * @param {string} notice.selectLabel the checkbox's name
   * @param {boolean} [notice.selected]
   * @param {boolean} [notice.current] the open row
   * @param {{ label: unknown, press: import('../../lib/ui_framework/component/render_arguments.js').BoundMethod }} notice.follow
   *   the follow-up button
   * @param {{ markAsRead?: { label: string, press: import('../../lib/ui_framework/component/render_arguments.js').BoundMethod } }} [notice.actions]
   *   the trailing actions, by name; `markAsRead` only on an unread notice, and required there
   * @param {{ label: string, groups: object[] }} notice.menu More: its name and MenuGroup options
   * @param {import('../../lib/ui_framework/component/render_arguments.js').BoundMethod} [notice.select] runs with
   *   `event.detail.selected` when the checkbox changes
   * @param {import('../../lib/ui_framework/component/render_arguments.js').BoundMethod} [notice.open] runs when the
   *   title is pressed
   * @returns {import('../../lib/ui_framework/component/render_arguments.js').PassedRenderArguments}
   * @throws {ArgumentError} when "Mark as read" is missing on an unread notice, or given on a read one
   */
  itemWith ({ id, title, word, time, sentence, unread = '', selectLabel, selected = false, current = false, follow, actions = {}, menu, select, open }) {
    this.#validateMarkAsReadIsGivenWhenUnread({ unread, actions })
    this.#validateMarkAsReadIsOnlyForAnUnreadNotice({ unread, actions })
    const describedBy = `${id}-title`
    return {
      id,
      prominent: unread !== '',
      selected,
      current,
      values: { marker: unread, selectLabel, interactive: true },
      slots: {
        default: title,
        descriptions: [
          this.#label.descriptionWith({ word, facts: time }),
          { wrap: true, slots: { default: sentence } }
        ],
        extra: this.#followButtonFor(follow, describedBy),
        trailingActions: actions.markAsRead ? [markAsReadButtonFor(actions.markAsRead)] : [],
        trailingMenu: {
          values: { align: 'end' },
          slots: {
            iconButton: {
              variant: 'invisible',
              size: 'small',
              aria: { describedby: describedBy },
              values: { label: menu.label },
              slots: { icon: { values: { name: 'more' } } }
            },
            groups: menu.groups
          }
        }
      },
      actions: { select, open }
    }
  }

  /**
   * The follow-up: a small Button with the kind's icon, if it has one,
   * heard with the notice's title.
   *
   * @param {{ label: unknown, press: import('../../lib/ui_framework/component/render_arguments.js').BoundMethod }} follow
   * @param {string} describedBy the title's id
   * @returns {import('lit-html').TemplateResult}
   */
  #followButtonFor ({ label, press }, describedBy) {
    const icon = this.#followIconName ? { leadingVisual: { values: { name: this.#followIconName } } } : {}
    return Button.render({ size: 'small', aria: { describedby: describedBy }, slots: { default: label, ...icon }, actions: { press } })
  }

  /**
   * An unread notice offers "Mark as read".
   *
   * @param {{ unread: string, actions: object }} notice
   * @throws {ArgumentError}
   */
  #validateMarkAsReadIsGivenWhenUnread ({ unread, actions }) {
    if (unread !== '' && !actions.markAsRead) {
      throw new ArgumentError({ message: 'NoticeRow: an unread notice needs actions.markAsRead', rule: 'markAsReadIsGivenWhenUnread' })
    }
  }

  /**
   * A read notice has nothing to mark: "Mark as unread" is out (decision 2), so it shows only More.
   *
   * @param {{ unread: string, actions: object }} notice
   * @throws {ArgumentError}
   */
  #validateMarkAsReadIsOnlyForAnUnreadNotice ({ unread, actions }) {
    if (unread === '' && actions.markAsRead) {
      throw new ArgumentError({ message: 'NoticeRow: a read notice cannot offer actions.markAsRead', rule: 'markAsReadIsOnlyForAnUnreadNotice' })
    }
  }
}

/**
 * "Mark as read", a trailing IconButton; ListItem makes it small, invisible and described by the title.
 *
 * @param {{ label: string, press: import('../../lib/ui_framework/component/render_arguments.js').BoundMethod }} markAsRead
 * @returns {import('../../lib/ui_framework/component/render_arguments.js').PassedRenderArguments}
 */
function markAsReadButtonFor ({ label, press }) {
  return { values: { label }, slots: { icon: { values: { name: 'check' } } }, actions: { press } }
}

// The follow-up icons are the boards' (#277); "Check the connection" and "Pair again" have none there.

/** @type {Readonly<Record<string, NoticeRow>>} */
const NOTICE_ROWS = Object.freeze({
  onYourRemarkable: new NoticeRow({ label: StateLabel.forNotice('onYourRemarkable'), followIconName: 'file' }),
  failed: new NoticeRow({ label: StateLabel.forNotice('failed'), followIconName: 'list' }),
  downloadsWaiting: new NoticeRow({ label: StateLabel.forNotice('downloadsWaiting'), followIconName: 'play' }),
  connection: new NoticeRow({ label: StateLabel.forNotice('connection'), followIconName: null }),
  nearing50Days: new NoticeRow({ label: StateLabel.forNotice('nearing50Days'), followIconName: 'file' }),
  accessWithdrawn: new NoticeRow({ label: StateLabel.forNotice('accessWithdrawn'), followIconName: null })
})
