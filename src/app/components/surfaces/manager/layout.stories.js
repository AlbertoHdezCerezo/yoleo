import { playground } from '../../../../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../../../../.storybook/showcase.js'
import { answering, cloudStories, CONNECTED, page, SEVERAL_LAYOUTS, VERSION } from '../layout_stories.js'
import { LayoutComponent } from './layout_component.js'

export default {
  title: 'Surfaces/Manager/Layout',
  parameters: { layout: 'fullscreen' }
}

/**
 * The Manager's layout. New download is its section, on a page with no documents; the other sections have no component
 * yet, so each shows its header with nothing under it.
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
      'behind the avatar, and the set-up wizard, with no tab current.'
  }, column(...LayoutComponent.sections.map(current => example(LayoutComponent.titleOf(current), layout({ current }))))))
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
  }, layout({ current: 'downloads' })))
}

// one export per story: Storybook indexes only named `export const` stories
const cloud = cloudStories(layout)
export const CloudChecking = cloud.CloudChecking
export const CloudNotConnected = cloud.CloudNotConnected
export const CloudNoAccess = cloud.CloudNoAccess
export const CloudCheckFailed = cloud.CloudCheckFailed
export const CloudStatusChangedLater = cloud.CloudStatusChangedLater
