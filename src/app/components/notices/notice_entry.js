import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import StateLabel from '../../../lib/ui_framework/components/state_label.js'
import { ArgumentError, describe } from '../../../lib/ui_framework/errors.js'

/**
 * One notice as an entry of the Notices timeline, on every surface: the
 * time above the title; the kind's icon on the rail, in the kind's tone,
 * filled while unread; the notice's sentence; its follow-up under it, an
 * invisible small Button with an arrow, its words in line with the
 * title's; "Mark as read" while unread, then More. Notices are not selected
 * for a batch, so the entry has no checkbox.
 *
 * It is not a component: a TimelineGroup's `items` take only TimelineItem
 * options, so it gives a TimelineItem its options, as StateLabel gives a
 * ListItemDescription its own. Every word and method comes from the view
 * (CU-1, CU-2).
 *
 * @example
 * Ui.Timeline.render({
 *   aria: { label: 'Notices' },
 *   slots: {
 *     groups: [{
 *       slots: {
 *         heading: 'Today',
 *         items: [NoticeEntry.forNotice('failed').itemWith({
 *           id: 'notice-7',
 *           datetime: notice.at,
 *           time: '10:48',
 *           title: 'Couldn’t send “Quarterly letter, Q3”',
 *           sentence: 'The website refused access (403).',
 *           unread: 'Unread',
 *           follow: { label: 'Open the download', press: this.boundMethodToChildComponent('follow') },
 *           actions: { markAsRead: { label: 'Mark as read', press: this.boundMethodToChildComponent('markAsRead') } },
 *           menu: { label: 'More actions', groups: this.entryMenuGroups(notice) },
 *           open: this.boundMethodToChildComponent('showDetails')
 *         })]
 *       }
 *     }]
 *   }
 * })
 */
export default class NoticeEntry {
  /** @type {StateLabel} */
  #label

  /**
   * @param {object} entry
   * @param {StateLabel} entry.label the kind's tone and icon, on the rail
   */
  constructor ({ label }) {
    this.#label = label
  }

  /**
   * The entry of a notice of that kind.
   *
   * @param {string} kind one of `onYourRemarkable`, `failed`, `downloadsWaiting`, `connection`, `nearing50Days`,
   *   `accessWithdrawn`
   * @returns {NoticeEntry}
   * @throws {ArgumentError} when notices have no such kind
   */
  static forNotice (kind) {
    if (!Object.hasOwn(NOTICE_ENTRIES, kind)) {
      throw new ArgumentError({ message: `NoticeEntry: no notice kind ${describe(kind)}`, kind })
    }
    return NOTICE_ENTRIES[kind]
  }

  /**
   * The TimelineItem options of one notice, for a TimelineGroup's `items`.
   * The entry is always interactive: its title opens the notice's details.
   *
   * @param {object} notice
   * @param {string} notice.id the entry's id; its buttons and menu are described by `${id}-title`
   * @param {string} notice.datetime when it happened, an ISO time
   * @param {unknown} notice.time when it happened, formatted: the time alone, since the group says the day
   * @param {unknown} notice.title
   * @param {unknown} notice.sentence what happened, which wraps
   * @param {string} [notice.unread] the word screen readers hear for an unread notice; '' for a read one
   * @param {boolean} [notice.current] the open entry
   * @param {{ label: unknown, press: import('../../../lib/ui_framework/component/render_arguments.js').BoundMethod, loading?: boolean, loadingAnnouncement?: string }} notice.follow
   *   the follow-up button; `loading` while what it started runs, with the words screen readers hear then
   * @param {{ markAsRead?: { label: string, press: import('../../../lib/ui_framework/component/render_arguments.js').BoundMethod } }} [notice.actions]
   *   the trailing actions, by name; `markAsRead` only on an unread notice, and required there
   * @param {{ label: string, groups: object[] }} notice.menu More: its name and MenuGroup options
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').BoundMethod} [notice.open] runs when the
   *   title is pressed
   * @returns {import('../../../lib/ui_framework/component/render_arguments.js').PassedRenderArguments}
   * @throws {ArgumentError} when "Mark as read" is missing on an unread notice, or given on a read one
   */
  itemWith ({ id, datetime, time, title, sentence, unread = '', current = false, follow, actions = {}, menu, open }) {
    this.#validateMarkAsReadIsGivenWhenUnread({ unread, actions })
    this.#validateMarkAsReadIsOnlyForAnUnreadNotice({ unread, actions })
    const describedBy = `${id}-title`
    return {
      id,
      tone: this.#label.tone,
      unread: unread !== '',
      current,
      values: { datetime, unreadLabel: unread, interactive: true },
      slots: {
        time,
        icon: { values: { name: this.#label.iconName } },
        default: title,
        description: sentence,
        extra: followButtonFor(follow, describedBy),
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
      actions: { open }
    }
  }

  /**
   * An unread notice offers "Mark as read".
   *
   * @param {{ unread: string, actions: object }} notice
   * @throws {ArgumentError}
   */
  #validateMarkAsReadIsGivenWhenUnread ({ unread, actions }) {
    if (unread !== '' && !actions.markAsRead) {
      throw new ArgumentError({ message: 'NoticeEntry: an unread notice needs actions.markAsRead', rule: 'markAsReadIsGivenWhenUnread' })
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
      throw new ArgumentError({ message: 'NoticeEntry: a read notice cannot offer actions.markAsRead', rule: 'markAsReadIsOnlyForAnUnreadNotice' })
    }
  }
}

/**
 * The follow-up: an invisible small Button with an arrow after its words,
 * which line up with the title's, heard with the notice's title.
 *
 * @param {{ label: unknown, press: import('../../../lib/ui_framework/component/render_arguments.js').BoundMethod, loading?: boolean, loadingAnnouncement?: string }} follow
 * @param {string} describedBy the title's id
 * @returns {import('lit-html').TemplateResult}
 */
function followButtonFor ({ label, press, loading = false, loadingAnnouncement = '' }, describedBy) {
  return ButtonComponent.render({
    variant: 'invisible',
    size: 'small',
    loading,
    // the button's own padding, given back, so its words start under the title's
    classes: 'tw:-ml-2.5',
    aria: { describedby: describedBy },
    values: { loadingAnnouncement },
    slots: { default: label, trailingVisual: { values: { name: 'arrow-right' } } },
    actions: { press }
  })
}

/**
 * "Mark as read", a trailing IconButton; TimelineItem makes it small, invisible and described by the title.
 *
 * @param {{ label: string, press: import('../../../lib/ui_framework/component/render_arguments.js').BoundMethod }} markAsRead
 * @returns {import('../../../lib/ui_framework/component/render_arguments.js').PassedRenderArguments}
 */
function markAsReadButtonFor ({ label, press }) {
  return { values: { label }, slots: { icon: { values: { name: 'check' } } }, actions: { press } }
}

/** @type {Readonly<Record<string, NoticeEntry>>} */
const NOTICE_ENTRIES = Object.freeze(Object.fromEntries(StateLabel.noticeKinds.map(kind => [kind, new NoticeEntry({ label: StateLabel.forNotice(kind) })])))
