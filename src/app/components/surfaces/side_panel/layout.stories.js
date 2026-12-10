import { playground } from '../../../../../.storybook/playground.js'
import { appearances, example, examples, section, showcase } from '../../../../../.storybook/showcase.js'
import { RAIL_SECTIONS } from '../base_layout.js'
import { cloudStories, CONNECTED, page, SEVERAL_LAYOUTS, VERSION } from '../layout_stories.js'
import { LayoutComponent } from './layout_component.js'

export default {
  title: 'Surfaces/SidePanel/Layout',
  parameters: { layout: 'fullscreen' }
}

/**
 * The side panel's layout. New download is its section, on a page with no documents; the other sections have no component
 * yet, so each shows its header with nothing under it.
 *
 * @param {{ current?: string }} options
 * @returns {import('lit-html').TemplateResult}
 */
const layout = ({ current = 'new-download' }) =>
  page(LayoutComponent.render({ values: { section: current, version: VERSION } }), 'sidePanel')

export const Overview = {
  parameters: { ...SEVERAL_LAYOUTS, ...CONNECTED },
  render: () => showcase(section({
    title: 'Side panel layout',
    description: 'The side panel (Ds01): PanelFrame with the navigation rail and the footer, drawn once, and ' +
      'the current section inside it. The profile and the set-up wizard open ' +
      'the Manager; the side panel stays open beside it.'
  }, appearances(() => example('Side panel', layout({})))))
}

export const Playground = {
  ...playground(LayoutComponent, {
    args: { version: VERSION, cloudState: 'connected' },
    frame: (component) => page(component, 'sidePanel')
  }),
  parameters: CONNECTED
}

export const Sections = {
  parameters: { ...SEVERAL_LAYOUTS, ...CONNECTED },
  render: () => showcase(section({
    title: 'Sections',
    description: 'The five sections of the rail, each current in turn: its button marked, its title in the header. ' +
      'Pressing a button switches the section inside the frame.'
  }, examples(...RAIL_SECTIONS.map(current => example(LayoutComponent.titleOf(current), layout({ current }))))))
}

// one export per story: Storybook indexes only named `export const` stories
const cloud = cloudStories(layout)
export const CloudChecking = cloud.CloudChecking
export const CloudNotConnected = cloud.CloudNotConnected
export const CloudNoAccess = cloud.CloudNoAccess
export const CloudCheckFailed = cloud.CloudCheckFailed
export const CloudStatusChangedLater = cloud.CloudStatusChangedLater
