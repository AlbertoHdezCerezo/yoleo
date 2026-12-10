import { contextOf } from '../../../../context/provided_context.js'
import { ConnectManager } from '../../../../managers/account/connect_manager.js'
import { UnpairManager } from '../../../../managers/account/unpair_manager.js'
import { ListManager } from '../../../../managers/configurations/list_manager.js'
import { ShowManager } from '../../../../managers/profile/show_manager.js'
import { Account } from '../../../../models/account.js'
import { DownloadConfiguration } from '../../../../models/download_configuration.js'
import { AccountAlreadyConnectedError, NoAccountError } from '../../../../models/errors.js'
import { BaseApi } from '../../../../../lib/remarkable_cloud/base_api/base_api.js'
import { BaseComponent, html, StimulusValueTypes } from '../../../../../lib/ui_framework/index.js'
import { LinkComponent } from '../../../../../lib/ui_framework/components/link_component.js'
import { TextComponent } from '../../../../../lib/ui_framework/components/text_component.js'
import { SetupWizardCardComponent } from '../../../pairing/setup_wizard_card_component.js'

/** The wizard's steps: signing in and pressing Connect, the connection made, and where documents go. */
const SIGN_IN = 'signIn'
const CONNECTED = 'connected'
const DONE = 'done'

/** What went wrong at step 1, each with its banner; `NONE` when nothing did. */
const NONE = ''
const SIGN_IN_FIRST = 'signInFirst'
const IN_USE = 'inUse'
const UNREACHABLE = 'unreachable'
const FAILED = 'failed'
const DISCONNECT_FAILED = 'disconnectFailed'

/** Where the user signs in, and signs up, at reMarkable (SE-6). */
const MY_REMARKABLE_URL = 'https://my.remarkable.com'
const SIGN_UP_URL = 'https://my.remarkable.com/signup'
const NEW_TAB_HINT = '(opens in a new tab)'

/** Where the wizard's end leads: the Manager reads the same address when it opens there. */
const CONFIGURATIONS = 'configurations'
const NEW_DOWNLOAD = 'new-download'

/** The wizard's words, in English until the translations (CU-1). */
const TOTAL_STEPS = 3
const STEPS = Object.freeze({
  [SIGN_IN]: { current: 1, title: 'Step 1 of 3 · Sign in' },
  [CONNECTED]: { current: 2, title: 'Step 2 of 3 · Connected' },
  [DONE]: { current: 3, title: 'Step 3 of 3 · Done' }
})
const HEADING = 'Connect YoLeo to your reMarkable'
const INTRO = 'YoLeo sends documents to your tablet through your reMarkable account. Connect it once; you won’t need to do it again on this browser.'
const CONNECTION_TITLE = 'Connected to your reMarkable account'
const CONNECTION_WORDS = Object.freeze({ connected: 'Connected', folder: 'Documents go to' })
const BANNERS = Object.freeze({
  [SIGN_IN_FIRST]: { heading: 'You’re not signed in', description: 'Sign in at my.remarkable.com, then select Connect again.' },
  [IN_USE]: { heading: 'YoLeo is already connected', description: 'Disconnect the account in use, then select Connect.' },
  [UNREACHABLE]: { heading: 'Couldn’t reach reMarkable', description: 'Check your internet connection, then select Connect to try again.' },
  [FAILED]: { heading: 'Couldn’t connect', description: 'Something went wrong in YoLeo. Try again later.' },
  [DISCONNECT_FAILED]: { heading: 'Couldn’t disconnect', description: 'Something went wrong in YoLeo. Try again later.' }
})

/** The step-1 lines, laid out as PairingCodeBlock lays out its instructions. */
const SIGN_IN_LINES = 'tw:m-0 tw:pl-5 tw:list-decimal tw:flex tw:flex-col tw:gap-1.5 tw:font-ui tw:text-sm tw:leading-5'

/**
 * The Manager's set-up wizard (UC1, PA-1): the three steps that connect
 * YoLeo to the reMarkable account signed in at my.remarkable.com in this
 * browser, each drawn in a SetupWizardCard (PairP3, PairS4, PairS6). The
 * Manager's layout shows it in ManagerPage's set-up mode, so it draws the
 * card alone, not a `Section`: the card's heading is the page's only `h1`.
 *
 * 1. **Sign in.** Connect calls `Account.Connect`; while it waits, the card
 *    is busy (PairS1). Each way it can fail is a danger banner, and the user
 *    stays on the step: nobody signed in, an account already in use (PA-3,
 *    with a Disconnect that calls `Account.Unpair`), reMarkable not
 *    answering (F1, PairS3), or anything else. An account already in use
 *    when the wizard opens shows its banner straight away.
 * 2. **Connected:** since when (PA-2). Continue lists the configurations.
 * 3. **Done:** the connection again, where documents go (CO-1), and how to
 *    send one. Its link and its button switch to Configurations and New
 *    download.
 *
 * When the step changes, its heading takes the focus. Stopping halfway
 * leaves nothing saved by the wizard (UC1): the account is the manager's.
 * The account's cloud id never reaches the page's DOM (SE-5): the section
 * keeps only its id, its status and since when.
 *
 * @example
 * // the Manager layout's sectionComponents
 * Surfaces.Manager.Sections.PairingSection.render({
 *   values: { cloudState: this.cloudState, item: this.item },
 *   actions: { switchSection: this.boundMethodToChildComponent('switchSection') }   // event.detail: { section }
 * })
 */
export class PairingSectionComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // no box of its own: the card is the set-up page's centred child
    this.classes('tw:contents')

    // the sections' contract (docs/design/pages.md): the wizard shows neither
    this.value('cloudState', StimulusValueTypes.String, { default: 'connected', in: ['connected', 'checking', 'notConnected', 'noAccess'] })
    this.value('item', StimulusValueTypes.String, { default: '' })

    this.value('step', StimulusValueTypes.String, { default: SIGN_IN, in: [SIGN_IN, CONNECTED, DONE] })
    this.value('connecting', StimulusValueTypes.Boolean, { default: false })
    this.value('disconnecting', StimulusValueTypes.Boolean, { default: false })
    this.value('failure', StimulusValueTypes.String, { default: NONE, in: [NONE, ...Object.keys(BANNERS)] })
    // the account connected, as `#recordOf` keeps it, and the default configuration's `toObject()`; `{}` for none
    this.value('account', StimulusValueTypes.Object, { default: {} })
    this.value('configuration', StimulusValueTypes.Object, { default: {} })

    this.actions({ switchSection: 'yo-surfaces--manager--sections--pairing-section:switch-section' })

    this.validates('connectionNeedsAnAccount')
  }

  /**
   * Steps 2 and 3 show the connection: the account must be there.
   *
   * @param {import('../../../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static connectionNeedsAnAccount ({ step, account }) {
    return step === SIGN_IN || Object.keys(account).length > 0
  }

  /**
   * The step's card.
   *
   * @this {import('../../../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const card = { [SIGN_IN]: PairingSectionComponent.#signInCard, [CONNECTED]: PairingSectionComponent.#connectedCard, [DONE]: PairingSectionComponent.#doneCard }[this.step]
    return SetupWizardCardComponent.render({ id: `${this.id}-card`, ...card(this) })
  }

  /**
   * Step 1 (PairP3, with the sign-in): busy while connecting (PairS1), and
   * the banner of what went wrong. The intro shows in every state, so the
   * card doesn't jump when Connect fails.
   *
   * @param {import('../../../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} section
   * @returns {object} SetupWizardCard's options
   */
  static #signInCard (section) {
    return {
      busy: section.connecting,
      slots: {
        steps: PairingSectionComponent.#stepsOf(SIGN_IN),
        heading: HEADING,
        description: INTRO,
        default: PairingSectionComponent.#signInLines(section),
        banner: PairingSectionComponent.#bannerOf(section),
        secondaryAction: {
          attributes: { href: SIGN_UP_URL },
          values: { external: true, externalHint: NEW_TAB_HINT },
          slots: { default: 'I don’t have a reMarkable account' }
        },
        primaryAction: {
          values: { loadingAnnouncement: 'Connecting to your reMarkable account' },
          slots: { default: section.connecting ? 'Connecting…' : 'Connect' }
        }
      },
      actions: { proceed: section.boundMethodToChildComponent('connectAccount') }
    }
  }

  /**
   * Step 2 (PairS4, without its password line): the connection alone, and Continue.
   *
   * @param {import('../../../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} section
   * @returns {object} SetupWizardCard's options
   */
  static #connectedCard (section) {
    return {
      values: { connectionTitle: CONNECTION_TITLE },
      slots: {
        steps: PairingSectionComponent.#stepsOf(CONNECTED),
        heading: HEADING,
        connection: PairingSectionComponent.#connectionOf(section),
        primaryAction: { slots: { default: 'Continue' } }
      },
      actions: { proceed: section.boundMethodToChildComponent('showDone') }
    }
  }

  /**
   * Step 3 (PairS6): the connection, where documents go, and how to send one.
   *
   * @param {import('../../../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} section
   * @returns {object} SetupWizardCard's options
   */
  static #doneCard (section) {
    const button = TextComponent.render({ font: 'ui', weight: 'semibold', slots: { default: 'Download to reMarkable' } })
    return {
      values: { connectionTitle: CONNECTION_TITLE },
      slots: {
        steps: PairingSectionComponent.#stepsOf(DONE),
        heading: 'YoLeo is ready',
        description: 'Documents you send will arrive on the tablets of this reMarkable account.',
        connection: PairingSectionComponent.#connectionOf(section),
        default: TextComponent.render({
          tag: 'p',
          font: 'ui',
          slots: { default: html`To send a document, open YoLeo from the browser’s toolbar on a page that links to it, then select ${button}.` }
        }),
        // the Manager's own address for the section, so opening it in a new tab or window works too
        secondaryAction: {
          attributes: { href: `?section=${CONFIGURATIONS}` },
          slots: { default: 'Change where documents go' },
          actions: { follow: section.boundMethodToChildComponent('changeFolder') }
        },
        primaryAction: { slots: { default: 'Start using YoLeo' } }
      },
      actions: { proceed: section.boundMethodToChildComponent('finish') }
    }
  }

  /**
   * @param {string} step
   * @returns {object} SetupSteps' options
   */
  static #stepsOf (step) {
    return { values: { ...STEPS[step], total: TOTAL_STEPS } }
  }

  /**
   * The two sign-in lines, a real ordered list; the address an external Link.
   *
   * @param {import('../../../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} section
   * @returns {import('lit-html').TemplateResult}
   */
  static #signInLines (section) {
    const line = words => html`<li>${TextComponent.render({ font: 'ui', size: 'medium', slots: { default: words } })}</li>`
    const address = LinkComponent.render({
      attributes: { href: MY_REMARKABLE_URL },
      values: { external: true, externalHint: NEW_TAB_HINT },
      slots: { default: 'my.remarkable.com' }
    })
    return section.htmlTag('ol', { classes: SIGN_IN_LINES }).render(html`
      ${line(html`Sign in to your reMarkable account at ${address}.`)}
      ${line('Come back here and select Connect.')}`)
  }

  /**
   * What went wrong, as a danger banner; with an account in use, its
   * Disconnect, loading while it disconnects.
   *
   * @param {import('../../../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} section
   * @returns {object | null} Banner's options; none when nothing went wrong
   */
  static #bannerOf (section) {
    if (section.failure === NONE) return null

    const disconnect = section.failure === IN_USE
      ? {
          loading: section.disconnecting,
          values: { loadingAnnouncement: 'Disconnecting the account' },
          slots: { default: 'Disconnect' },
          actions: { press: section.boundMethodToChildComponent('unpairAccount') }
        }
      : null
    return { variant: 'danger', slots: { ...BANNERS[section.failure], primaryAction: disconnect } }
  }

  /**
   * The connection's details, from the models (PA-2, CO-1).
   *
   * @param {import('../../../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} section
   * @returns {object} DescriptionList's options
   */
  static #connectionOf (section) {
    const configuration = Object.keys(section.configuration).length > 0 ? DownloadConfiguration.fromObject(section.configuration) : null
    return SetupWizardCardComponent.connectionFor(Account.fromObject(section.account), {
      words: CONNECTION_WORDS,
      dateFormat: new Intl.DateTimeFormat(navigator.language, { dateStyle: 'long', timeStyle: 'short' }),
      configuration
    })
  }

  /** An account already in use shows its banner when the wizard opens, before Connect is pressed. */
  connect () {
    this.#run('looking for an account in use', async () => {
      if (await ShowManager.call() !== null) this.failureValue = IN_USE
    })
  }

  /**
   * The step's heading takes the focus, so screen readers start the new step from the top.
   *
   * @param {string} step
   * @param {string | undefined} previousStep none on connect, when nothing changed
   */
  stepValueChanged (step, previousStep) {
    if (previousStep !== undefined) this.#headingElement()?.focus()
  }

  /**
   * Step 1's Connect: connects the account signed in at my.remarkable.com,
   * then shows step 2; otherwise the banner of what went wrong, the focus
   * staying on Connect. Anything but the three failures the user can act
   * on also goes to the application's handler. While Disconnect runs,
   * Connect waits for it: it would find the account still in use.
   */
  connectAccount () {
    if (this.disconnectingValue) return

    this.#run('connecting the account', async () => {
      this.failureValue = NONE
      this.connectingValue = true
      try {
        const account = await ConnectManager.call(contextOf(this.element))
        this.accountValue = PairingSectionComponent.#recordOf(account)
        this.stepValue = CONNECTED
      } catch (error) {
        this.failureValue = PairingSectionComponent.#failureOf(error)
        if (this.failureValue === FAILED) throw error
      } finally {
        this.connectingValue = false
      }
    })
  }

  /**
   * The in-use banner's Disconnect: unpairs the account in use, so the
   * user can press Connect. With none in use any more (another page
   * unpaired it), there is nothing left to do either. Connect takes the
   * focus, as the banner and its button go.
   */
  unpairAccount () {
    this.#run('disconnecting the account', async () => {
      this.disconnectingValue = true
      try {
        await UnpairManager.call(contextOf(this.element))
        this.failureValue = NONE
      } catch (error) {
        // nothing in use: what Disconnect was for
        if (!(error instanceof NoAccountError)) {
          this.failureValue = DISCONNECT_FAILED
          throw error
        }
        this.failureValue = NONE
      } finally {
        this.disconnectingValue = false
      }
      this.#submitElement().focus()
    })
  }

  /**
   * Step 2's Continue: step 3, with where documents go. When the
   * configurations can't be listed, step 3 leaves that row out, and the
   * error goes to the application's handler.
   */
  showDone () {
    this.#run('listing the configurations', async () => {
      try {
        const [defaultConfiguration] = await ListManager.call()
        this.configurationValue = defaultConfiguration.toObject()
      } finally {
        this.stepValue = DONE
      }
    })
  }

  /** Step 3's Start using YoLeo: New download. */
  finish () {
    this.dispatch('switch-section', { detail: { section: NEW_DOWNLOAD } })
  }

  /**
   * Step 3's Change where documents go: Configurations, in this Manager. A
   * click with a modifier key is the browser's: a new tab or window there.
   *
   * @param {MouseEvent} event the link's click
   */
  changeFolder (event) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

    event.preventDefault()
    this.dispatch('switch-section', { detail: { section: CONFIGURATIONS } })
  }

  /** The layout's own `switchSection`: nothing to do before it. */
  switchSection () {}

  /**
   * @param {Error} error what Connect threw
   * @returns {string} the failure the banner says
   */
  static #failureOf (error) {
    if (error instanceof BaseApi.AccessLostError) return SIGN_IN_FIRST
    if (error instanceof AccountAlreadyConnectedError) return IN_USE
    if (error instanceof BaseApi.NetworkError) return UNREACHABLE
    return FAILED
  }

  /**
   * What the section keeps of a connected account: what the card shows,
   * never the cloud's id for it, which is the user's (SE-5).
   *
   * @param {Account} account
   * @returns {{ id: string, status: string, connectedAt: string }}
   */
  static #recordOf ({ id, status, connectedAt }) {
    return { id, status, connectedAt }
  }

  /** @returns {HTMLElement | null} the card's heading, the step's `h1` */
  #headingElement () {
    return this.element.querySelector(`#${this.element.id}-card-heading`)
  }

  /** @returns {HTMLButtonElement} the card's primary action, Connect at step 1 */
  #submitElement () {
    return this.element.querySelector('button[type="submit"]')
  }

  /**
   * Runs an action's work; an error nothing else handles goes to the
   * application's handler rather than becoming an unhandled rejection.
   *
   * @param {string} what what the work was doing, for the handler's message
   * @param {() => Promise<void>} work
   */
  #run (what, work) {
    work().catch(error => this.application.handleError(error, `Failed ${what}`, {}))
  }
}
