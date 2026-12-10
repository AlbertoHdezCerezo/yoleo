import { contextOf } from '../../../../context/provided_context.js'
import { UnpairManager } from '../../../../managers/account/unpair_manager.js'
import { ShowManager } from '../../../../managers/profile/show_manager.js'
import { Account } from '../../../../models/account.js'
import { NoAccountError } from '../../../../models/errors.js'
import { BaseComponent, html, StimulusValueTypes } from '../../../../../lib/ui_framework/index.js'
import { BlankslateComponent } from '../../../../../lib/ui_framework/components/blankslate_component.js'
import { ConfirmationDialogComponent } from '../../../../../lib/ui_framework/components/confirmation_dialog_component.js'
import { ToastComponent } from '../../../../../lib/ui_framework/components/toast_component.js'
import { SectionComponent } from '../../../layout/section_component.js'
import { AccountCardComponent } from '../../../profile/account_card_component.js'
import { BaseLayout } from '../../base_layout.js'

const PENDING = 'pending'
const CONNECTED = 'connected'
const ACCESS_LOST = 'accessLost'
const NO_ACCOUNT = 'noAccount'
const FAILED = 'failed'

/** The section the no-account state's Connect switches to (UC1). */
const PAIRING = 'pairing'

/** The section's words, in English until the translations come (CU-1). */
const WORDS = Object.freeze({
  noAccount: Object.freeze({
    heading: 'Not connected to a reMarkable account',
    description: 'Connect YoLeo to send documents to your tablet.',
    action: 'Connect'
  }),
  failed: Object.freeze({ heading: 'Couldn’t load your account', action: 'Try again' }),
  // by the account's status: disconnecting a connected account (UC2), removing one whose access was lost (UC4)
  confirm: Object.freeze({
    connected: Object.freeze({
      heading: 'Disconnect YoLeo from this account?',
      subtitle: 'There’s no undo: to send documents again, you connect again. Your download history stays.',
      cancel: 'Keep it connected',
      confirm: 'Disconnect'
    }),
    accessLost: Object.freeze({
      heading: 'Remove this connection?',
      subtitle: 'You can connect again afterwards. Your download history stays.',
      cancel: 'Keep it',
      confirm: 'Remove'
    })
  }),
  unpaired: Object.freeze({
    connected: 'Disconnected. YoLeo no longer sends documents to this account.',
    accessLost: 'Connection removed.'
  }),
  unpairFailed: 'Couldn’t disconnect. Try again.',
  dismiss: 'Dismiss'
})

/**
 * The profile, in the Manager: the reMarkable account YoLeo is connected
 * to, since when and in which state (PA-2, PA-5), with the link to manage
 * it at my.remarkable.com, and unpairing it after confirming: disconnecting
 * a connected account (UC2, PA-4), removing one whose access was lost (UC4,
 * PA-6). With no account it says so and offers to connect (UC1's trigger),
 * which switches to the set-up wizard. Only the Manager shows it: the
 * popup's and the side panel's avatar open the Manager on it.
 *
 * It reads the account with the `Profile.Show` page manager and renders it
 * from the Account model, kept as its `toObject()`. It reads it again when
 * the cloud's state the layout gives it changes: the layout's check records
 * an access reMarkable withdrew (PA-5), and its `CloudStatusChanged` says
 * another page connected or disconnected one. Unpairing is `Account.Unpair`; the
 * history stays either way. It shows no e-mail address and logs nothing
 * about the account (SE-5).
 *
 * See docs/design/pages.md › The sections' contract.
 *
 * @example
 * // the Manager's layout, through its sectionComponents
 * Surfaces.Manager.Sections.ProfileSection.render({
 *   values: { cloudState: 'connected', item: '' },
 *   actions: { switchSection: this.boundMethodToChildComponent('switchSection') }
 * })
 */
export class ProfileSectionComponent extends BaseComponent {
  static {
    this.value('cloudState', StimulusValueTypes.String, { default: 'connected', in: ['connected', 'checking', 'notConnected', 'noAccess'] })
    this.value('item', StimulusValueTypes.String, { default: '' })
    this.actions({ switchSection: 'yo-surfaces--manager--sections--profile-section:switch-section' })

    this.value('state', StimulusValueTypes.String, { default: PENDING, in: [PENDING, CONNECTED, ACCESS_LOST, NO_ACCOUNT, FAILED] })
    // the Account's toObject(), while one is in use
    this.value('account', StimulusValueTypes.Object, { default: {} })
    this.value('confirming', StimulusValueTypes.Boolean, { default: false })
    this.value('unpairing', StimulusValueTypes.Boolean, { default: false })
    this.value('toastMessage', StimulusValueTypes.String, { default: '' })
    this.value('toastVariant', StimulusValueTypes.String, { default: 'success', in: ['success', 'danger'] })
    this.target('connect')
  }

  /**
   * The header, then the account's card or a blank slate, the confirmation
   * and the Toast.
   *
   * @this {import('../../../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const content = this.htmlTag('div', { classes: 'tw:flex-1 tw:flex tw:flex-col tw:items-start tw:py-6 tw:overflow-y-auto' })
    return SectionComponent.render({
      surface: 'manager',
      slots: {
        header: { slots: { title: BaseLayout.titleOf('profile') } },
        default: html`
          ${content.render(ProfileSectionComponent.#stateOf(this))}
          ${ProfileSectionComponent.#confirmationOf(this)}
          ${ToastComponent.render({
            variant: this.toastVariant,
            values: { message: this.toastMessage, dismissLabel: WORDS.dismiss },
            actions: { hide: this.boundMethodToChildComponent('clearToast') }
          })}`
      }
    })
  }

  /**
   * @param {import('../../../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} section
   * @returns {import('lit-html').TemplateResult} what the state shows: the card, loading or loaded, or a blank slate
   */
  static #stateOf (section) {
    switch (section.state) {
      case PENDING:
        return AccountCardComponent.render({ loading: true })
      case NO_ACCOUNT:
        return BlankslateComponent.render({
          slots: {
            visual: { values: { name: 'cloud-off' } },
            heading: WORDS.noAccount.heading,
            description: WORDS.noAccount.description,
            primaryAction: {
              slots: { default: WORDS.noAccount.action },
              // the section's target, for the focus once unpaired: render() takes no Stimulus target for a parent's
              data: { [`${section.identifier}-target`]: 'connect' },
              actions: { press: section.boundMethodToChildComponent('pair') }
            }
          }
        })
      case FAILED:
        return BlankslateComponent.render({
          variant: 'danger',
          slots: {
            visual: { values: { name: 'cloud-off' } },
            heading: WORDS.failed.heading,
            primaryAction: { slots: { default: WORDS.failed.action }, actions: { press: section.boundMethodToChildComponent('show') } }
          }
        })
      default:
        return AccountCardComponent.render({
          unpairing: section.unpairing,
          props: { account: Account.fromObject(section.account) },
          actions: { unpair: section.boundMethodToChildComponent('confirmUnpair') }
        })
    }
  }

  /**
   * The question before unpairing (US-3), worded for the account's status.
   *
   * @param {import('../../../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} section
   * @returns {import('lit-html').TemplateResult}
   */
  static #confirmationOf (section) {
    const words = WORDS.confirm[section.state === ACCESS_LOST ? ACCESS_LOST : CONNECTED]
    return ConfirmationDialogComponent.render({
      values: { open: section.confirming },
      slots: { heading: words.heading, subtitle: words.subtitle, cancelButton: words.cancel, confirmButton: words.confirm },
      actions: {
        confirm: section.boundMethodToChildComponent('unpairAccount'),
        cancel: section.boundMethodToChildComponent('keepConnected')
      }
    })
  }

  /** Once unpaired, the no-account state's Connect takes the focus: the button that was pressed is gone. */
  #focusConnectAfterRender = false

  /** Shows the account. */
  connect () {
    this.show()
  }

  /**
   * The cloud's state changed: the account may have too, so it is read
   * again, keeping what shows until it is read. Not when Stimulus first
   * reports the value, which `connect` reads for, nor while the layout checks.
   *
   * @param {string} state
   * @param {string | undefined} previous
   */
  cloudStateValueChanged (state, previous) {
    if (previous === undefined || previous === state || state === 'checking') return

    this.#run('reading the account again', () => this.#read())
  }

  /** Reads the account: pending at once, then its state (PE-1). The failed state's Try again too. */
  show () {
    this.stateValue = PENDING
    this.#run('reading the account', () => this.#read())
  }

  /** The card's button: asks first (UC2 step 1). */
  confirmUnpair () {
    this.confirmingValue = true
  }

  /** The confirmation's safe answer: nothing changes (UC2's "the user does not confirm"). */
  keepConnected () {
    this.confirmingValue = false
  }

  /** The confirmation's danger answer: disconnects the account, or removes the connection whose access was lost. */
  unpairAccount () {
    this.confirmingValue = false
    this.#run('unpairing the account', () => this.#unpair())
  }

  /** The no-account state's Connect: the set-up wizard (UC1). */
  pair () {
    this.dispatch('switch-section', { detail: { section: PAIRING } })
  }

  /** The Toast left: its message is forgotten, so the same one shows again next time. */
  clearToast () {
    this.toastMessageValue = ''
  }

  /** The switchSection action's own method, before the layout's. */
  switchSection () {}

  /** The state has rendered: a question about an account no longer in use is put away. */
  stateValueChanged (state) {
    if (state !== CONNECTED && state !== ACCESS_LOST) this.confirmingValue = false
    if (state !== NO_ACCOUNT || !this.#focusConnectAfterRender) return

    this.#focusConnectAfterRender = false
    this.connectTarget.focus()
  }

  async #read () {
    let account
    try {
      account = await ShowManager.call()
    } catch (error) {
      this.stateValue = FAILED
      throw error
    }
    this.#showAccount(account)
  }

  async #unpair () {
    const status = this.stateValue === ACCESS_LOST ? ACCESS_LOST : CONNECTED
    this.unpairingValue = true
    this.#focusConnectAfterRender = true
    try {
      await UnpairManager.call(contextOf(this.element))
    } catch (error) {
      // with no account there was nothing left to unpair: what the user asked for (NoAccount)
      if (!(error instanceof NoAccountError)) {
        this.#focusConnectAfterRender = false
        this.unpairingValue = false
        this.#say('danger', WORDS.unpairFailed)
        throw error
      }
    }
    this.unpairingValue = false
    this.#showAccount(null)
    this.#say('success', WORDS.unpaired[status])
  }

  /** @param {Account | null} account the account in use, or none */
  #showAccount (account) {
    this.accountValue = account === null ? {} : account.toObject()
    this.stateValue = account === null ? NO_ACCOUNT : account.status
  }

  /**
   * @param {'success' | 'danger'} variant
   * @param {string} message
   */
  #say (variant, message) {
    this.toastVariantValue = variant
    this.toastMessageValue = message
  }

  /**
   * Runs async work from an action or a callback, handing its error to
   * Stimulus's error handler rather than leaving it unhandled.
   *
   * @param {string} what the work, for the handler's message
   * @param {() => Promise<void>} work
   */
  #run (what, work) {
    work().catch(error => this.application.handleError(error, `Failed ${what}`, {}))
  }
}
