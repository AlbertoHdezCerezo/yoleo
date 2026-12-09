import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../../../.storybook/showcase.js'
import { Account } from '../../models/account.js'
import { DownloadConfiguration } from '../../models/download_configuration.js'
import { html } from '../../../lib/ui_framework/index.js'
import { LinkComponent } from '../../../lib/ui_framework/components/link_component.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'
import { ManagerPageComponent } from '../layout/manager_page_component.js'
import { SetupWizardCardComponent } from './setup_wizard_card_component.js'

// A Manager tab shows one wizard card at a time: the stories put a light and a dark one, or several steps, on one
// canvas, so the cards' regions repeat their names.
const SEVERAL_CARDS = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } }
// The pages of In the page add their mains to the cards.
const SEVERAL_PAGES = {
  a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }, { id: 'landmark-no-duplicate-main', enabled: false }] } }
}

export default { title: 'Pairing/SetupWizardCard', parameters: { layout: 'fullscreen' } }

// The board's 520px, never wider than the canvas; in appearances(), light and dark sit side by side from md up, so
// each is also capped to half the window. Without it a card is only as wide as its words in example()'s wrapper.
const CARD_WIDTH = 'tw:w-130 tw:max-w-[calc(100vw-6rem)] tw:md:max-w-[calc(50vw-5rem)]'

/**
 * @param {object} options SetupWizardCard's options
 * @returns {import('lit-html').TemplateResult} the card at the board's width
 */
const wizard = options => html`<div class=${CARD_WIDTH}>${SetupWizardCardComponent.render(options)}</div>`

/** The step-1 lines, laid out as PairingCodeBlock lays out its instructions. */
const SIGN_IN_LINES = 'tw:m-0 tw:pl-5 tw:list-decimal tw:flex tw:flex-col tw:gap-1.5 tw:font-ui tw:text-sm tw:leading-5'

const HEADING = 'Connect YoLeo to your reMarkable'
const INTRO = 'YoLeo sends documents to your tablet through your reMarkable account. Connect it once; you won’t need to do it again on this browser.'
const CONNECTION_TITLE = 'Connected to your reMarkable account'
const WORDS = { connected: 'Connected', folder: 'Documents go to' }
const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeStyle: 'short', timeZone: 'UTC' })

/** The danger banners of step 1, as the view passes them. */
const BANNERS = {
  signInFirst: { heading: 'You’re not signed in', description: 'Sign in at my.remarkable.com, then select Connect again.' },
  alreadyConnected: { heading: 'YoLeo is already connected', description: 'Disconnect the current account in your profile first.' },
  unreachable: { heading: 'Couldn’t reach reMarkable', description: 'Check your internet connection, then select Connect to try again.' },
  failed: { heading: 'Couldn’t connect', description: 'Something went wrong in YoLeo. Try again later.' }
}

// Made-up values only: the cloud's id for the account is the user's (SE-5), and the card never shows it.
const ACCOUNT = new Account({
  id: 'account-fixture',
  cloudAccountId: 'cloud-account-fixture',
  connectedAt: '2026-12-08T15:42:00.000Z'
})
const DEFAULT_CONFIGURATION = new DownloadConfiguration({ kind: 'default', folderPath: '/YoLeo' })

/**
 * The two sign-in lines of step 1, the address an external Link: a function, so each card renders a Link of its own.
 *
 * @returns {import('lit-html').TemplateResult}
 */
const signInLines = () => {
  const line = words => html`<li>${TextComponent.render({ font: 'ui', size: 'medium', slots: { default: words } })}</li>`
  const address = LinkComponent.render({
    attributes: { href: 'https://my.remarkable.com' },
    values: { external: true, externalHint: '(opens in a new tab)' },
    slots: { default: 'my.remarkable.com' }
  })
  return html`<ol class=${SIGN_IN_LINES}>
    ${line(html`Sign in to your reMarkable account at ${address}.`)}
    ${line('Come back here and select Connect.')}
  </ol>`
}

/**
 * Step 1 (PairP3, with the sign-in).
 *
 * @param {{ connecting?: boolean, failure?: keyof BANNERS | null }} [state] connecting (PairS1), or Connect's failure
 * @returns {object} SetupWizardCard's options
 */
const signIn = ({ connecting = false, failure = null } = {}) => ({
  busy: connecting,
  slots: {
    steps: { values: { current: 1, total: 3, title: 'Step 1 of 3 · Sign in' } },
    heading: HEADING,
    description: INTRO,
    default: signInLines(),
    banner: failure ? { variant: 'danger', slots: BANNERS[failure] } : null,
    // the view's link to reMarkable's sign-up page on my.remarkable.com (SE-6)
    secondaryAction: {
      attributes: { href: '#sign-up' },
      values: { external: true, externalHint: '(opens in a new tab)' },
      slots: { default: 'I don’t have a reMarkable account' }
    },
    primaryAction: {
      values: { loadingAnnouncement: 'Connecting to your reMarkable account' },
      slots: { default: connecting ? 'Connecting…' : 'Connect' }
    }
  }
})

/**
 * Step 2 (PairS4, without its password line): the connection alone, and Continue.
 *
 * @returns {object} SetupWizardCard's options
 */
const connected = () => ({
  values: { connectionTitle: CONNECTION_TITLE },
  slots: {
    steps: { values: { current: 2, total: 3, title: 'Step 2 of 3 · Connected' } },
    heading: HEADING,
    connection: SetupWizardCardComponent.connectionFor(ACCOUNT, { words: WORDS, dateFormat: DATE_FORMAT }),
    primaryAction: { slots: { default: 'Continue' } }
  }
})

/**
 * Step 3 (PairS6): the connection again, where documents go, and how to send one.
 *
 * @param {{ configuration?: DownloadConfiguration | null }} [state] without it, no "Documents go to"
 * @returns {object} SetupWizardCard's options
 */
const done = ({ configuration = DEFAULT_CONFIGURATION } = {}) => ({
  values: { connectionTitle: CONNECTION_TITLE },
  slots: {
    steps: { values: { current: 3, total: 3, title: 'Step 3 of 3 · Done' } },
    heading: 'YoLeo is ready',
    description: 'Documents you send will arrive on the tablets of this reMarkable account.',
    connection: SetupWizardCardComponent.connectionFor(ACCOUNT, { words: WORDS, dateFormat: DATE_FORMAT, configuration }),
    default: TextComponent.render({
      tag: 'p',
      font: 'ui',
      slots: { default: html`To send a document, right-click a link to a PDF or EPUB and choose ${TextComponent.render({ font: 'ui', weight: 'semibold', slots: { default: 'Download to reMarkable' } })}.` }
    }),
    secondaryAction: { attributes: { href: '#configurations' }, slots: { default: 'Change where documents go' } },
    primaryAction: { slots: { default: 'Start using YoLeo' } }
  }
})

export const Overview = {
  parameters: SEVERAL_CARDS,
  render: () => showcase(section({
    title: 'SetupWizardCard',
    description: 'The card each step of the connection wizard is drawn in: the steps, the step’s heading and intro, ' +
      'the connection’s green panel, the step’s content and a banner, then the footer with a link and the primary action.'
  }, appearances(() => column(
    example('Step 1 · Sign in (PairP3)', wizard(signIn())),
    example('Step 3 · Done (PairS6)', wizard(done()))))))
}

// plain words in the content, so the Controls panel can edit them; the stories below show the lines with their Link
export const Playground = playground(SetupWizardCardComponent, {
  args: { ...signIn(), slots: { ...signIn().slots, default: 'Sign in at my.remarkable.com, then select Connect.' } }
})

export const Steps = {
  parameters: SEVERAL_CARDS,
  render: () => showcase(section({
    title: 'Steps',
    description: 'The three steps: signing in and selecting Connect, the connection made, and where documents go.'
  }, appearances(() => column(
    example('Step 1 of 3 · Sign in (PairP3)', wizard(signIn())),
    example('Step 2 of 3 · Connected (PairS4, no password line)', wizard(connected())),
    example('Step 3 of 3 · Done (PairS6)', wizard(done()))))))
}

export const SignIn = {
  parameters: SEVERAL_CARDS,
  name: 'Sign in',
  render: () => showcase(section({
    title: 'Sign in',
    description: 'Step 1 while connecting, and after each of Connect’s failures: the intro stays, and the danger banner ' +
      'under the lines is announced as an alert.'
  }, appearances(() => column(
    example('At rest (PairP3)', wizard(signIn())),
    example('Connecting · Connect loading, the link hidden (PairS1)', wizard(signIn({ connecting: true }))),
    example('You’re not signed in', wizard(signIn({ failure: 'signInFirst' }))),
    example('YoLeo is already connected', wizard(signIn({ failure: 'alreadyConnected' }))),
    example('reMarkable can’t be reached (PairS3)', wizard(signIn({ failure: 'unreachable' }))),
    example('Couldn’t connect', wizard(signIn({ failure: 'failed' })))))))
}

export const FromTheModel = {
  parameters: SEVERAL_CARDS,
  name: 'From the model',
  render: () => showcase(section({
    title: 'From the model',
    description: 'SetupWizardCard.connectionFor maps a connected Account to the panel’s details: since when it is connected, and ' +
      'where documents go when the default DownloadConfiguration is given. No e-mail address.'
  }, appearances(() => column(
    example('Account and the default configuration', wizard(done())),
    example('Account alone: the configurations couldn’t be listed', wizard(done({ configuration: null })))))))
}

/**
 * The set-up page of a Manager tab at 1280×800, as on PairP3, scrolling sideways on a narrower canvas.
 *
 * @param {object} card SetupWizardCard's options
 * @param {'light' | 'dark'} appearance
 * @returns {import('lit-html').TemplateResult}
 */
const page = (card, appearance) => html`
  <div class="tw:relative tw:w-[min(1282px,calc(100vw-3rem))] tw:overflow-x-auto tw:border tw:border-line">
    <div data-appearance=${appearance} class="tw:h-[800px] tw:w-[1280px]">${ManagerPageComponent.render({
      mode: 'setup',
      slots: {
        topBar: {
          mode: 'setup',
          values: { label: `YoLeo, ${appearance}` },
          slots: { setupTitle: 'Set up', help: { attributes: { href: '#help' }, slots: { default: 'Help with set-up' } } }
        },
        default: SetupWizardCardComponent.render(card),
        footer: { values: { version: '0.1.0' }, slots: { default: 'Not an official reMarkable product' } }
      }
    })}</div>
  </div>`

export const InThePage = {
  name: 'In the page',
  parameters: SEVERAL_PAGES,
  render: () => showcase(section({
    title: 'In the page',
    description: 'The card alone on ManagerPageComponent’s set-up mode: centred on the sunk background, under the TopBar in ' +
      'its set-up mode, above the footer.'
  }, column(
    example('Step 1 · Sign in (PairP3) · Light', page(signIn(), 'light')),
    example('Step 3 · Done (PairS6) · Dark', page(done(), 'dark')))))
}
