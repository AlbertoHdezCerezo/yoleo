import { BaseComponent, html } from '../../../lib/ui_framework/index.js'
import { BannerComponent } from '../../../lib/ui_framework/components/banner_component.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { CardComponent } from '../../../lib/ui_framework/components/card_component.js'
import { DescriptionListComponent } from '../../../lib/ui_framework/components/description_list_component.js'
import { LinkComponent } from '../../../lib/ui_framework/components/link_component.js'
import { SkeletonComponent } from '../../../lib/ui_framework/components/skeleton_component.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'

/** Where the user manages the apps connected to their reMarkable account (PA-2). */
const MANAGE_URL = 'https://my.remarkable.com'

/** The card's words, in English until the translations come (CU-1). */
const WORDS = Object.freeze({
  heading: 'reMarkable account',
  connectedAt: 'Connected',
  status: 'Status',
  statuses: Object.freeze({ connected: 'Connected', accessLost: 'Access lost' }),
  manage: 'Manage connected apps at my.remarkable.com',
  externalHint: '(opens in a new tab)',
  accessLost: Object.freeze({ heading: 'YoLeo can’t reach this account', description: 'Remove this connection, then connect again.' }),
  unpair: Object.freeze({ connected: 'Disconnect', accessLost: 'Remove connection' }),
  unpairing: Object.freeze({ connected: 'Disconnecting YoLeo from your reMarkable account', accessLost: 'Removing the connection' })
})

/** The date it was connected, in the browser's language until the profile has one (CU-1). */
const DATE_FORMAT = new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeStyle: 'short' })

/** The skeleton's lines while the account loads: the two details' widths. */
const SKELETON_WIDTHS = Object.freeze(['55%', '35%'])

/**
 * The reMarkable account YoLeo is connected to, as the profile shows it: a
 * Card, a `section` named by its "reMarkable account" heading, with since
 * when it is connected and its status in words (PA-2), the external link to
 * manage it at my.remarkable.com, and the button that unpairs it:
 * Disconnect for a connected account (PA-4), Remove connection for one whose
 * access was lost, which also shows an attention Banner saying so (PA-5,
 * PA-6). It shows no e-mail address (SE-5): the Account model has none.
 *
 * It renders from the Account model, passed as a prop. While the account
 * loads (`loading`), the details are Skeleton lines and the card is busy,
 * so the loaded account is read once. Pressing the button dispatches
 * `unpair`; the caller confirms it, and sets `unpairing` while it waits.
 *
 * @example
 * Profile.AccountCard.render({
 *   unpairing: this.unpairing,
 *   props: { account: Account.fromObject(this.account) },
 *   actions: { unpair: this.boundMethodToChildComponent('confirmUnpair') }
 * })
 * Profile.AccountCard.render({ loading: true })
 */
export class AccountCardComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // at most 640px wide, at the start of the page's column
    this.classes('tw:w-full tw:max-w-160')
    // no look of their own: they choose the card's content and the button's
    this.variants('loading', { false: '', true: '' }, { default: false })
    this.variants('unpairing', { false: '', true: '' }, { default: false })
    this.prop('account')
    this.actions({ unpair: 'yo-profile--account-card:unpair' })

    this.validates('accountMustBeGivenOnceLoaded')
  }

  /**
   * Once loaded, the card shows an account in use: connected, or with its access lost.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static accountMustBeGivenOnceLoaded ({ loading, account }) {
    return loading || Object.hasOwn(WORDS.statuses, account?.status ?? '')
  }

  /**
   * The Card: the account's details and its footer, or Skeleton lines while it loads.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    if (this.loading) {
      return CardComponent.render({
        tag: 'section',
        padding: 'spacious',
        values: { headingTag: 'h2' },
        aria: { busy: true },
        slots: {
          heading: WORDS.heading,
          default: html`${SKELETON_WIDTHS.map(width => SkeletonComponent.render({ variant: 'text', values: { width } }))}`
        }
      })
    }

    return CardComponent.render({
      tag: 'section',
      padding: 'spacious',
      values: { headingTag: 'h2' },
      slots: {
        heading: WORDS.heading,
        default: AccountCardComponent.#detailsOf(this.account),
        footer: AccountCardComponent.#footerOf(this)
      }
    })
  }

  /**
   * Since when it is connected and its status, and, when its access was lost, the Banner saying so.
   *
   * @param {import('../../models/account.js').Account} account
   * @returns {import('lit-html').TemplateResult}
   */
  static #detailsOf (account) {
    const details = DescriptionListComponent.render({
      layout: 'columns',
      slots: {
        items: [
          {
            slots: {
              term: WORDS.connectedAt,
              default: html`<time datetime=${account.connectedAt}>${DATE_FORMAT.format(new Date(account.connectedAt))}</time>`
            }
          },
          { slots: { term: WORDS.status, default: WORDS.statuses[account.status] } }
        ]
      }
    })
    const accessLost = account.status === 'accessLost' && BannerComponent.render({
      variant: 'attention',
      values: { headingTag: 'h3' },
      slots: { heading: WORDS.accessLost.heading, description: WORDS.accessLost.description, leadingVisual: { values: { name: 'cloud-off' } } }
    })
    return html`${details}${accessLost || ''}`
  }

  /**
   * The link to manage it at my.remarkable.com, at the start, and the button that unpairs it, at the end.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} card
   * @returns {import('lit-html').TemplateResult}
   */
  static #footerOf (card) {
    const { status } = card.account
    // a Link takes the font around it: the interface's, as the button beside it
    const manage = TextComponent.render({
      font: 'ui',
      classes: 'tw:me-auto',
      slots: {
        default: LinkComponent.render({
          variant: 'muted',
          attributes: { href: MANAGE_URL },
          values: { external: true, externalHint: WORDS.externalHint },
          slots: { default: WORDS.manage }
        })
      }
    })
    const unpair = ButtonComponent.render({
      variant: 'danger',
      // in a narrow window the link wraps, never the button's label
      classes: 'tw:shrink-0',
      loading: card.unpairing,
      values: { loadingAnnouncement: WORDS.unpairing[status] },
      slots: { default: WORDS.unpair[status] },
      actions: { press: card.boundMethodToChildComponent('requestUnpair') }
    })
    return html`${manage}${unpair}`
  }

  /** The button's press: the caller decides, after confirming. */
  requestUnpair () {
    this.dispatch('unpair')
  }

  /** The unpair action's own method, before the caller's. */
  unpair () {}
}
