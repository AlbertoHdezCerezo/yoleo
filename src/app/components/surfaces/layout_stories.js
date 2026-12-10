import { html } from 'lit-html'
import { section, showcase } from '../../../../.storybook/showcase.js'
import { MockScript, MockStep } from '../../context/mock/mock_script.js'
import { CloudStatusChanged } from '../../events/cloud/cloud_status_changed.js'
import { ConnectivityCheckManager } from '../../managers/cloud/connectivity_check_manager.js'
import { ScanManager } from '../../managers/pages/scan_manager.js'
import { BaseApi } from '../../../lib/remarkable_cloud/base_api/base_api.js'

/**
 * What the surfaces' layout stories share: each page's size, the cloud's
 * check answered by the story, and the cloud status's stories.
 */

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
export const SEVERAL_LAYOUTS = {
  a11y: { config: { rules: [{ id: 'landmark-no-duplicate-main', enabled: false }, { id: 'landmark-unique', enabled: false }] } }
}

export const VERSION = '1.0.0'

/**
 * The cloud's check is a page manager: it reaches the reMarkable cloud, which a story doesn't have. Each story
 * answers it itself (`calls`, .storybook/application_context.js), and the page's scan, which New download reads
 * the reader's tab with: a page with no documents.
 *
 * @param {() => Promise<string>} check what Cloud.ConnectivityCheck.call() does in the story
 * @param {object} [applicationContext] the story's other context parameters
 * @returns {object} the story's `parameters.applicationContext`
 */
export const answering = (check, applicationContext = {}) => ({
  ...applicationContext,
  calls: () => new Map([[ConnectivityCheckManager, check], [ScanManager, async () => []]])
})

export const CONNECTED = { applicationContext: answering(async () => 'connected') }

/**
 * @param {unknown} content what a layout's render() returns
 * @param {'popup' | 'sidePanel' | 'manager'} surface
 * @returns {import('lit-html').TemplateResult} the content in a box its page's size, scrolling when it doesn't fit
 */
export const page = (content, surface) => html`
  <div class="tw:w-fit tw:max-w-full tw:overflow-auto tw:border tw:border-line">
    <div class="${SIZES[surface]}">${content}</div>
  </div>`

/**
 * The cloud status's stories, for a surface's layout.
 *
 * @param {(options: { current: string }) => import('lit-html').TemplateResult} layout draws the layout at a section
 * @returns {Record<string, object>} the stories, by export name
 */
export const cloudStories = (layout) => {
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
