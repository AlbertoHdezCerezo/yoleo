import { html } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, section, showcase } from '../../../.storybook/showcase.js'
import { MockScript, MockStep } from '../../app/context/mock/mock_script.js'
import { CloudStatusChanged } from '../../app/events/cloud/cloud_status_changed.js'
import { ConnectivityCheckManager } from '../../app/managers/cloud/connectivity_check_manager.js'
import { OpenManagerManager } from '../../app/managers/pages/open_manager_manager.js'
import { RAIL_SECTIONS, SECTIONS } from '../../app/pages/section_address.js'
import { BaseApi } from '../../lib/remarkable_cloud/base_api/base_api.js'
import AppLayout from './app_layout_controller.js'

export default {
  title: 'Layout/AppLayout',
  parameters: { layout: 'fullscreen' },
  // The layouts follow the preview's address, which Storybook keeps from one story to the next: each starts with none.
  beforeEach: () => { window.history.replaceState(null, '', window.location.pathname + window.location.search) }
}

// The pages' sizes: the popup's 480×600 (decision 1), a side panel 400px wide, and a Manager tab. Each page keeps
// its size in a box that scrolls when the canvas, or half of it in appearances(), is narrower.
const SIZES = {
  popup: 'tw:w-[480px] tw:h-[600px]',
  sidePanel: 'tw:w-[400px] tw:h-[700px]',
  manager: 'tw:w-[1280px] tw:h-[720px]'
}

// Several layouts on one page repeat what is once per page in the extension: a main, and the navigation's name.
const SEVERAL_LAYOUTS = {
  a11y: { config: { rules: [{ id: 'landmark-no-duplicate-main', enabled: false }, { id: 'landmark-unique', enabled: false }] } }
}

const VERSION = '1.0.0'

/**
 * The cloud's check and the Manager's opening are page managers: they reach the reMarkable cloud and the
 * browser's tabs, which a story has neither of. Each story answers them itself (`calls`, .storybook/application_context.js).
 *
 * @param {() => Promise<string>} check what Cloud.ConnectivityCheck.call() does in the story
 * @param {object} [applicationContext] the story's other context parameters
 * @returns {object} the story's `parameters.applicationContext`
 */
const answering = (check, applicationContext = {}) => ({
  ...applicationContext,
  // the Manager is not there to open: the popup's avatar and pairing do nothing visible
  calls: () => new Map([[ConnectivityCheckManager, check], [OpenManagerManager, async () => {}]])
})

const CONNECTED = { applicationContext: answering(async () => 'connected') }

/**
 * The layout with no section components, so each section shows its header with nothing under it, in a box its
 * page's size.
 *
 * @param {object} options
 * @param {'popup' | 'sidePanel' | 'manager'} [options.surface]
 * @param {string} [options.current] the section shown
 * @param {string} [options.currentItemId]
 * @returns {import('lit-html').TemplateResult}
 */
const layout = ({ surface = 'popup', current = 'new-download', currentItemId = '' }) =>
  page(AppLayout.render({ surface, values: { section: current, currentItemId, version: VERSION }, props: { sections: {} } }), surface)

/**
 * @param {unknown} content what AppLayout.render() returns
 * @param {'popup' | 'sidePanel' | 'manager'} surface
 * @returns {import('lit-html').TemplateResult} the content in a box its page's size, scrolling when it doesn't fit
 */
const page = (content, surface) => html`
  <div class="tw:w-fit tw:max-w-full tw:overflow-auto tw:border tw:border-line">
    <div class="${SIZES[surface]}">${content}</div>
  </div>`

export const Overview = {
  parameters: { ...SEVERAL_LAYOUTS, ...CONNECTED },
  render: () => showcase(section({
    title: 'AppLayout',
    description: 'The layout each of YoLeo’s pages shows: the frame, drawn once (the popup and the side panel with ' +
      'the navigation rail, the Manager with the top bar, the footer on all three), and the current section inside ' +
      'it. With no section components yet, each section shows its header with nothing under it.'
  },
  // labels rather than group() headings: an h3 after the frame's h1 would skip a level
  appearances(() => column(
    example('Popup, 480×600 (Dp01)', layout({})),
    example('Side panel (Ds01)', layout({ surface: 'sidePanel' })),
    example('Manager (Dm01)', layout({ surface: 'manager' }))))))
}

export const Playground = {
  ...playground(AppLayout, {
    args: { version: VERSION, cloudState: 'connected', props: { sections: {} } },
    frame: (component, { surface }) => page(component, surface)
  }),
  parameters: CONNECTED
}

export const Sections = {
  parameters: { ...SEVERAL_LAYOUTS, ...CONNECTED },
  render: () => showcase(
    section({
      title: 'In the popup',
      description: 'The five sections of the rail, each current in turn: its item marked, its title in the header. The ' +
        'items are links to the section’s address, which the layout follows.'
    }, examples(...RAIL_SECTIONS.map(current => example(AppLayout.titleOf(current), layout({ current }))))),
    section({
      title: 'In the Manager',
      description: 'The same sections as the top bar’s tabs, and the two only the Manager shows: the profile, behind ' +
        'the avatar, and the set-up wizard, with no tab current.'
    }, column(...SECTIONS.map(current => example(AppLayout.titleOf(current), layout({ surface: 'manager', current }))))),
    section({
      title: 'An item open',
      description: '#documents/d12: the layout hands the item, as currentItemId, to the section’s component, which ' +
        'opens it.'
    }, column(example('Documents, d12 open', layout({ surface: 'manager', current: 'documents', currentItemId: 'd12' }))))
  )
}

export const SetUpFirst = {
  name: 'Set-up first',
  parameters: {
    applicationContext: answering(async () => 'noAccess', { sender: 'manager', seed: (fixtures) => { fixtures.account = null } })
  },
  render: () => showcase(section({
    title: 'Set-up first',
    description: 'With no account, the Manager opens on the set-up wizard, whatever section it was opened on (UC1). ' +
      'Its component is not there yet, so it shows its header with nothing under it.'
  }, layout({ surface: 'manager', current: 'downloads' })))
}

/**
 * One story of the cloud's status, in the popup.
 *
 * @param {object} options
 * @param {string} options.name the story's name
 * @param {string} options.description
 * @param {() => Promise<string>} options.check what the check does
 * @param {object} [options.applicationContext] the story's context's parameters
 * @returns {object} the story
 */
const cloudStory = ({ name, description, check, applicationContext }) => ({
  name,
  parameters: { applicationContext: answering(check, applicationContext) },
  render: () => showcase(section({ title: name, description }, layout({ current: 'downloads' })))
})

export const CloudChecking = cloudStory({
  name: 'Cloud status · checking',
  description: 'While the check waits for the cloud, the indicator turns a spinner where its dot goes (PE-1). This ' +
    'check never answers.',
  check: () => new Promise(() => {})
})

export const CloudConnected = cloudStory({
  name: 'Cloud status · connected',
  description: 'The cloud answered, and YoLeo reaches the account.',
  check: async () => 'connected'
})

export const CloudNotConnected = cloudStory({
  name: 'Cloud status · not connected',
  description: 'reMarkable did not answer. Pressing the indicator checks again.',
  check: async () => 'notConnected'
})

export const CloudNoAccess = cloudStory({
  name: 'Cloud status · no access',
  description: 'YoLeo has no account, or its access to it was lost.',
  check: async () => 'noAccess'
})

export const CloudCheckFailed = cloudStory({
  name: 'Cloud status · a failed check',
  description: 'The cloud answered in a way YoLeo cannot read: to the reader, it is not connected.',
  check: async () => { throw new BaseApi.ProtocolError('The cloud answered in a way YoLeo cannot read') }
})

export const CloudStatusChangedLater = cloudStory({
  name: 'Cloud status · changed by another page',
  description: 'Connected at first; two seconds later another page unpairs the account, and every page follows ' +
    'CloudStatusChanged.',
  check: async () => 'connected',
  applicationContext: {
    setUp: (context) => context.play(new MockScript([
      new MockStep({ afterMs: 2000, event: new CloudStatusChanged({ state: 'noAccess' }, { sender: 'manager' }) })
    ]))
  }
})
