import { playground } from '../../../../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../../../../.storybook/showcase.js'
import { LayoutComponent } from './layout_component.js'
import { html } from 'lit-html'
import { MockScript, MockStep } from '../../../context/mock/mock_script.js'
import { CloudStatusChanged } from '../../../events/cloud/cloud_status_changed.js'
import { ConnectivityCheckManager } from '../../../managers/cloud/connectivity_check_manager.js'
import { ConnectManager } from '../../../managers/account/connect_manager.js'
import { Account } from '../../../models/account.js'
import { BaseApi } from '../../../../lib/remarkable_cloud/base_api/base_api.js'

export default {
  title: 'Surfaces/Manager/Layout',
  parameters: { layout: 'fullscreen' }
}

// The page sizes, the cloud's check answered by the story, and the cloud status's stories.

/**
 * The pages' sizes: the popup's 480×600 (decision 1), a side panel 400px wide, and a Manager tab. Each page keeps
 * its size in a box that scrolls when the canvas, or half of it in appearances(), is narrower.
 */
const SIZES = {
  popup: 'tw:w-[480px] tw:h-[600px]',
  sidePanel: 'tw:w-[400px] tw:h-[700px]',
  manager: 'tw:w-[1280px] tw:h-[720px]'
}

/** Several layouts on one page repeat what is once per page in the extension: a main, and the navigation's name. */
const SEVERAL_LAYOUTS = {
  a11y: { config: { rules: [{ id: 'landmark-no-duplicate-main', enabled: false }, { id: 'landmark-unique', enabled: false }] } }
}

const VERSION = '1.0.0'

/**
 * The cloud's check is a page manager: it reaches the reMarkable cloud, which a story doesn't have. Each story
 * answers it itself (`calls`, .storybook/application_context.js).
 *
 * @param {() => Promise<string>} check what Cloud.ConnectivityCheck.call() does in the story
 * @param {object} [applicationContext] the story's other context parameters
 * @returns {object} the story's `parameters.applicationContext`
 */
const answering = (check, applicationContext = {}) => ({
  ...applicationContext,
  calls: () => new Map([[ConnectivityCheckManager, check]])
})

const CONNECTED = { applicationContext: answering(async () => 'connected') }

/** Made-up: the cloud's id for the account is the user's (SE-5). */
const CLOUD_ACCOUNT_ID = 'cloud-account-fixture'

/**
 * `Account.Connect` with the cloud answered by the story: after a while, the account is recorded in the story's
 * vault, as the manager records it, and the other pages are told the cloud is connected.
 *
 * @param {object} context the page's application context
 * @returns {Promise<Account>} the connected account
 */
const connect = async (context) => {
  await new Promise(resolve => setTimeout(resolve, 1500))
  const account = await Account.connect({ cloudAccountId: CLOUD_ACCOUNT_ID })
  await context.publish(new CloudStatusChanged({ state: 'connected' }, { sender: context.sender }))
  return account
}

/**
 * @param {unknown} content what a layout's render() returns
 * @param {'popup' | 'sidePanel' | 'manager'} surface
 * @returns {import('lit-html').TemplateResult} the content in a box its page's size, scrolling when it doesn't fit
 */
const page = (content, surface) => html`
  <div class="tw:w-fit tw:max-w-full tw:overflow-auto tw:border tw:border-line">
    <div class="${SIZES[surface]}">${content}</div>
  </div>`

/**
 * The cloud status's stories, for a surface's layout.
 *
 * @param {(options: { current: string }) => import('lit-html').TemplateResult} layout draws the layout at a section
 * @returns {Record<string, object>} the stories, by export name
 */
const cloudStories = (layout) => {
  const cloudStory = ({ name, description, check, applicationContext }) => ({
    name,
    parameters: { applicationContext: answering(check, applicationContext) },
    render: () => showcase(section({ title: name, description }, layout({ current: 'downloads' })))
  })

  return {
    CloudChecking: cloudStory({
      name: 'Cloud status · checking',
      description: 'While the check waits for the cloud, the indicator turns a spinner where its dot goes (PE-1). ' +
        'This check never answers.',
      check: () => new Promise(() => {})
    }),
    CloudNotConnected: cloudStory({
      name: 'Cloud status · not connected',
      description: 'reMarkable did not answer. Pressing the indicator checks again.',
      check: async () => 'notConnected'
    }),
    CloudNoAccess: cloudStory({
      name: 'Cloud status · no access',
      description: 'YoLeo has no account, or its access to it was lost.',
      check: async () => 'noAccess'
    }),
    CloudCheckFailed: cloudStory({
      name: 'Cloud status · a failed check',
      description: 'The cloud answered in a way YoLeo cannot read: to the reader, it is not connected.',
      check: async () => { throw new BaseApi.ProtocolError('The cloud answered in a way YoLeo cannot read') }
    }),
    CloudStatusChangedLater: cloudStory({
      name: 'Cloud status · changed by another page',
      description: 'Connected at first; two seconds later another page unpairs the account, and every page ' +
        'follows CloudStatusChanged.',
      check: async () => 'connected',
      applicationContext: {
        setUp: (context) => context.play(new MockScript([
          new MockStep({ afterMs: 2000, event: new CloudStatusChanged({ state: 'noAccess' }, { sender: 'manager' }) })
        ]))
      }
    })
  }
}

/**
 * The Manager's layout. A section with no component yet shows its header with nothing under it.
 *
 * @param {{ current?: string, item?: string }} options
 * @returns {import('lit-html').TemplateResult}
 */
const layout = ({ current = 'new-download', item = '' }) =>
  page(LayoutComponent.render({ values: { section: current, item, version: VERSION } }), 'manager')

export const Overview = {
  parameters: { ...SEVERAL_LAYOUTS, ...CONNECTED },
  render: () => showcase(section({
    title: 'Manager layout',
    description: 'The Manager, in a tab (Dm01): ManagerPage with the top bar and the footer, drawn once, and the ' +
      'current section inside it. It opens on the section its address names (?section=…&item=…), and the tab’s ' +
      'title follows the section.'
  }, appearances(() => example('Manager', layout({})))))
}

export const Playground = {
  ...playground(LayoutComponent, {
    args: { version: VERSION, cloudState: 'connected' },
    frame: (component) => page(component, 'manager')
  }),
  parameters: CONNECTED
}

export const Sections = {
  parameters: { ...SEVERAL_LAYOUTS, ...CONNECTED },
  render: () => showcase(section({
    title: 'Sections',
    description: 'The rail’s five sections as the top bar’s tabs, and the two only the Manager shows: the profile, ' +
      'behind the avatar, with no tab current, and the set-up wizard, on the set-up page. The story’s vault has an ' +
      'account, so the wizard says one is in use.'
  }, column(...LayoutComponent.sections.map(current => example(LayoutComponent.titleOf(current), layout({ current }))))))
}

export const SetUpFirst = {
  name: 'Set-up first',
  parameters: {
    applicationContext: {
      sender: 'manager',
      seed: (fixtures) => { fixtures.account = null },
      calls: () => new Map([[ConnectivityCheckManager, async () => 'noAccess'], [ConnectManager, connect]])
    }
  },
  render: () => showcase(section({
    title: 'Set-up first',
    description: 'With no account, the Manager opens on the set-up wizard, whatever section it was opened on (UC1): ' +
      'the set-up page, with the TopBar in its set-up mode and the card centred. Connect connects after a while, and ' +
      'the wizard’s end switches to New download or Configurations, where the cloud status shows it connected.'
  }, layout({ current: 'downloads' })))
}

// one export per story: Storybook indexes only named `export const` stories
const cloud = cloudStories(layout)
export const CloudChecking = cloud.CloudChecking
export const CloudNotConnected = cloud.CloudNotConnected
export const CloudNoAccess = cloud.CloudNoAccess
export const CloudCheckFailed = cloud.CloudCheckFailed
export const CloudStatusChangedLater = cloud.CloudStatusChangedLater
