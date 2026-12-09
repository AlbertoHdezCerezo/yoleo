import { BaseComponent, html, nothing, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { ArgumentError, describe } from '../../../lib/ui_framework/errors.js'
import { BannerComponent } from '../../../lib/ui_framework/components/banner_component.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { CardComponent } from '../../../lib/ui_framework/components/card_component.js'
import { DescriptionListComponent } from '../../../lib/ui_framework/components/description_list_component.js'
import { HeadingComponent } from '../../../lib/ui_framework/components/heading_component.js'
import { IconComponent } from '../../../lib/ui_framework/components/icon_component.js'
import { LinkComponent } from '../../../lib/ui_framework/components/link_component.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'
import { SetupStepsComponent } from './setup_steps_component.js'

/** The step's parts under SetupStepsComponent, 20px apart; SetupStepsComponent sits 24px above them. */
const BODY = 'tw:flex tw:flex-col tw:gap-6'
const PARTS = 'tw:flex tw:flex-col tw:gap-5'

/** The connection's green panel (PairS4): its header on the success tint, over the details. */
const CONNECTION = 'tw:border tw:border-success tw:bg-surface'
const CONNECTION_HEADER = 'tw:flex tw:items-center tw:gap-3 tw:px-4 tw:py-3 tw:bg-success-tint tw:border-b tw:border-success'
const CONNECTION_BODY = 'tw:px-4 tw:py-3'

/** The 28px green badge holding the check, as DownloadOutcome draws it. */
const BADGE = 'tw:flex tw:size-7 tw:shrink-0 tw:items-center tw:justify-center tw:bg-success tw:text-success-on'

/** The secondary link sits at the start of the footer, the primary action at its end. */
const AT_THE_START = 'tw:me-auto'

/**
 * The words of the connection's details, in the user's language (CU-1).
 *
 * @typedef {object} ConnectionWords
 * @property {string} connected the term of the date it was connected: "Connected"
 * @property {string} folder the term of the default folder: "Documents go to"
 */

/**
 * The card each step of the connection wizard is drawn in (UC1, PA-1): the
 * centred 520px card of the Manager's set-up page (PairP3, PairS4, PairS6).
 * Top to bottom: SetupSteps, the step's `h1` heading, its intro, the green
 * panel with the connection's details, the step's content and a banner;
 * then the footer, with an optional link at its start and the primary
 * action at its end. There is no Back: no step goes back.
 *
 * It is a real `<form>`, holding a Card that is a `section` named by the
 * heading. The primary action is its submit button, and `proceed` runs on
 * submit without the page navigating. While `busy` (connecting, PairS1),
 * the button is loading, the link is hidden, and a second submit stops
 * before the caller's methods.
 *
 * The card lays the parts out and gives them their look: the heading is an
 * `h1` (the page's only one) with the id `<id>-heading` and `tabindex="-1"`,
 * so the view moves focus to it when the step changes; the banner is
 * announced, as it comes from pressing the primary action; the link is
 * muted; the button is primary and the form's submit. Each replaces what
 * the caller passes. What each step says, when it is busy and what the
 * actions do are the view's.
 *
 * `SetupWizardCard.connectionFor(account, { words, dateFormat, configuration })`
 * gives the `connection` slot's DescriptionList for a connected Account:
 * since when it is connected (PA-2), and where documents go when the
 * default DownloadConfiguration is given. YoLeo shows no e-mail address.
 *
 * @example
 * // step 1 (PairP3, with the sign-in)
 * SetupWizardCard.render({
 *   busy: this.connectingValue,   // PairS1
 *   slots: {
 *     steps: { values: { current: 1, total: 3, title: 'Step 1 of 3 · Sign in' } },
 *     heading: 'Connect YoLeo to your reMarkable',
 *     description: 'YoLeo sends documents to your tablet through your reMarkable account. Connect it once; you won’t need to do it again on this browser.',
 *     default: signInLines,
 *     banner: this.failureValue ? { variant: 'danger', slots: { heading: 'Couldn’t reach reMarkable', description: 'Check your internet connection, then select Connect to try again.' } } : null,
 *     secondaryAction: { attributes: { href: SIGN_UP_URL }, values: { external: true, externalHint: '(opens in a new tab)' }, slots: { default: 'I don’t have a reMarkable account' } },
 *     primaryAction: { values: { loadingAnnouncement: 'Connecting to your reMarkable account' }, slots: { default: this.connectingValue ? 'Connecting…' : 'Connect' } }
 *   },
 *   actions: { proceed: this.boundMethodToChildComponent('connectAccount') }
 * })
 *
 * @example
 * // step 3 (PairS6), from the models
 * SetupWizardCard.render({
 *   values: { connectionTitle: 'Connected to your reMarkable account' },
 *   slots: {
 *     steps: { values: { current: 3, total: 3, title: 'Step 3 of 3 · Done' } },
 *     heading: 'YoLeo is ready',
 *     description: 'Documents you send will arrive on the tablets of this reMarkable account.',
 *     connection: SetupWizardCard.connectionFor(account, {
 *       words: { connected: 'Connected', folder: 'Documents go to' },
 *       dateFormat: new Intl.DateTimeFormat(navigator.language, { dateStyle: 'long', timeStyle: 'short' }),
 *       configuration: defaultConfiguration
 *     }),
 *     default: Text.render({ tag: 'p', font: 'ui', slots: { default: howToSend } }),
 *     secondaryAction: { attributes: { href: '#configurations' }, slots: { default: 'Change where documents go' } },
 *     primaryAction: { slots: { default: 'Start using YoLeo' } }
 *   },
 *   actions: { proceed: this.boundMethodToChildComponent('finish') }
 * })
 */
export class SetupWizardCardComponent extends BaseComponent {
  static {
    this.defaultTag('form', { allowed: ['form'] })
    // up to 520px, narrower when its place is
    this.classes('tw:w-full tw:max-w-130')
    // no look of its own: it chooses the button's and the link's
    this.variants('busy', { false: '', true: '' }, { default: false })
    this.value('connectionTitle', StimulusValueTypes.String, { default: '' })
    this.rendersOne('steps', { component: SetupStepsComponent, required: true })
    this.rendersOne('heading', { required: true })
    this.rendersOne('description')
    this.rendersOne('connection', { component: DescriptionListComponent })
    this.rendersOne('default')
    this.rendersOne('banner', { component: BannerComponent })
    this.rendersOne('secondaryAction', { component: LinkComponent })
    this.rendersOne('primaryAction', { component: ButtonComponent, required: true })
    this.actions({ proceed: 'submit' })

    this.validates('connectionNeedsATitle')
  }

  /**
   * The connection's panel is a section named by its title.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static connectionNeedsATitle ({ connectionTitle, slots }) {
    return !slots.connection.hasContent || Boolean(connectionTitle)
  }

  /**
   * The `connection` slot's DescriptionList for a connected account: since
   * when it is connected, formatted with `dateFormat` (PA-2, CU-1), and the
   * default configuration's folder when it is given (CO-1). Nothing else
   * about the account is shown: no e-mail address.
   *
   * @param {import('../../models/account.js').Account} account
   * @param {object} options
   * @param {ConnectionWords} options.words
   * @param {Intl.DateTimeFormat} options.dateFormat formats the date it was connected
   * @param {import('../../models/download_configuration.js').DownloadConfiguration | null} [options.configuration]
   *   the default configuration, whose folder documents go to
   * @returns {import('../../../lib/ui_framework/component/render_arguments.js').PassedRenderArguments} DescriptionList's options
   * @throws {ArgumentError} when the account isn't connected
   */
  static connectionFor (account, { words, dateFormat, configuration = null }) {
    SetupWizardCardComponent.#validateIsConnected(account)
    const connected = {
      slots: {
        term: words.connected,
        default: html`<time datetime=${account.connectedAt}>${dateFormat.format(new Date(account.connectedAt))}</time>`
      }
    }
    const folder = configuration && { slots: { term: words.folder, default: configuration.folderPath } }
    return { slots: { items: folder ? [connected, folder] : [connected] } }
  }

  /**
   * Only a connected account has a connection to show.
   *
   * @param {import('../../models/account.js').Account} account
   * @throws {ArgumentError} naming the account by its id, never by its e-mail address (SE-5)
   */
  static #validateIsConnected (account) {
    if (account.status !== 'connected') {
      throw new ArgumentError({
        message: `SetupWizardCard: account ${describe(account.id)} is ${account.status}, not connected`,
        accountId: account.id
      })
    }
  }

  /**
   * The Card, named by the heading: SetupSteps, then the step's parts, then
   * the footer with the link and the primary action.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const headingId = `${this.id}-heading`
    const primaryAction = this.slots.primaryAction.render({ variant: 'primary', loading: this.busy, attributes: { type: 'submit' } })
    // a Link takes the font around it: the interface's 14px, as the button and the step's lines
    const secondaryAction = this.busy || !this.slots.secondaryAction.hasContent
      ? null
      : TextComponent.render({ font: 'ui', classes: AT_THE_START, slots: { default: this.slots.secondaryAction.render({ variant: 'muted' }) } })
    const parts = html`
      ${HeadingComponent.render({ tag: 'h1', id: headingId, attributes: { tabindex: '-1' }, slots: { default: this.slots.heading.render() } })}
      ${this.slots.description.hasContent ? TextComponent.render({ tag: 'p', tone: 'muted', slots: { default: this.slots.description.render() } }) : nothing}
      ${this.slots.connection.hasContent ? SetupWizardCardComponent.#connectionPanelFor(this) : nothing}
      ${this.slots.default.render()}
      ${this.slots.banner.render({ values: { announce: true } })}`
    return CardComponent.render({
      tag: 'section',
      padding: 'spacious',
      aria: { labelledby: headingId },
      slots: {
        default: this.htmlTag('div', { classes: BODY }).render(html`
          ${this.slots.steps.render()}
          ${this.htmlTag('div', { classes: PARTS }).render(parts)}`),
        footer: html`${secondaryAction ?? nothing}${primaryAction}`
      }
    })
  }

  /**
   * The green panel (PairS4): a section named by its title, the badge
   * beside it, then the connection's details in columns. The panel's state
   * is in the title's words; the badge is decoration.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} card
   * @returns {import('lit-html').TemplateResult}
   */
  static #connectionPanelFor (card) {
    const titleId = `${card.id}-connection-title`
    const badge = card.htmlTag('span', { classes: BADGE, aria: { hidden: true } })
    const title = TextComponent.render({ id: titleId, font: 'ui', weight: 'semibold', tone: 'success', slots: { default: card.connectionTitle } })
    return card.htmlTag('section', { classes: CONNECTION, aria: { labelledby: titleId } }).render(html`
      ${card.htmlTag('div', { classes: CONNECTION_HEADER }).render(html`${badge.render(IconComponent.render({ values: { name: 'check' } }))}${title}`)}
      ${card.htmlTag('div', { classes: CONNECTION_BODY }).render(card.slots.connection.render({ layout: 'columns' }))}`)
  }

  /**
   * The proceed action's own method, before the caller's: the page never
   * navigates, and while busy the caller's methods don't run again.
   *
   * @param {SubmitEvent} event
   */
  proceed (event) {
    event.preventDefault()
    if (this.busyValue) event.stopImmediatePropagation()
  }
}
