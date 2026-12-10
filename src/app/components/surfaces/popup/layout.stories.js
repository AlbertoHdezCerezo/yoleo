import { playground } from '../../../../../.storybook/playground.js'
import { appearances, example, examples, section, showcase } from '../../../../../.storybook/showcase.js'
import { RAIL_SECTIONS } from '../base_layout.js'
import { listed } from '../../configurations/configurations_section_stories.js'
import { cloudStories, CONNECTED, page, SEVERAL_LAYOUTS, VERSION } from '../layout_stories.js'
import { LayoutComponent } from './layout_component.js'

export default {
  title: 'Surfaces/Popup/Layout',
  parameters: { layout: 'fullscreen' }
}

/**
 * The popup's layout at a section: the sections registered so far draw themselves from the story's vault; the others
 * show their header with nothing under it.
 *
 * @param {{ current?: string }} options
 * @returns {import('lit-html').TemplateResult}
 */
const layout = ({ current = 'new-download' }) =>
  page(LayoutComponent.render({ values: { section: current, version: VERSION } }), 'popup')

export const Overview = {
  parameters: { ...SEVERAL_LAYOUTS, ...CONNECTED },
  render: () => showcase(section({
    title: 'Popup layout',
    description: 'The popup, 480×600 (Dp01): PanelFrame with the navigation rail and the footer, drawn once, and ' +
      'the current section inside it. The profile and the set-up wizard open the Manager, and the popup closes.'
  }, appearances(() => example('Popup', layout({})))))
}

export const Playground = {
  ...playground(LayoutComponent, {
    args: { version: VERSION, cloudState: 'connected' },
    frame: (component) => page(component, 'popup')
  }),
  parameters: CONNECTED
}

export const Sections = {
  parameters: { ...SEVERAL_LAYOUTS, ...CONNECTED },
  render: () => showcase(section({
    title: 'Sections',
    description: 'The five sections of the rail, each current in turn: its button marked, its title in the header. ' +
      'Pressing a button switches the section inside the frame.'
  }, examples(...RAIL_SECTIONS.map(current => example(LayoutComponent.titleOf(current), layout({ current })))))),
  // the Configurations section lists from the story's vault: the story ends once it has
  play: ({ canvasElement }) => listed(canvasElement)
}

// one export per story: Storybook indexes only named `export const` stories
const cloud = cloudStories(layout)
export const CloudChecking = cloud.CloudChecking
export const CloudNotConnected = cloud.CloudNotConnected
export const CloudNoAccess = cloud.CloudNoAccess
export const CloudCheckFailed = cloud.CloudCheckFailed
export const CloudStatusChangedLater = cloud.CloudStatusChangedLater
