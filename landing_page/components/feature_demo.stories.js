import { playground } from '../../.storybook/playground.js'
import { appearances, column, example, group, section, showcase } from '../../.storybook/showcase.js'
import { html } from '../../src/lib/ui_framework/index.js'
import { FeatureDemoComponent } from './feature_demo_component.js'

export default { title: 'Webpage/FeatureDemo', parameters: { layout: 'fullscreen' } }

// A demo fills its column; an example's frame fits its content, so each gets the stage's width on the site, within its panel.
const stage = content => html`<div class="tw:w-140 tw:max-w-[calc(100vw-6rem)] tw:md:max-w-[calc(50vw-6rem)]">${content}</div>`

const demo = (id, name, step) => stage(FeatureDemoComponent.render({ id, demo: name, ...(step !== undefined && { values: { step } }) }))

const REDUCED_MOTION = 'With reduced motion nothing moves, and the two looping demos show their still step.'

export const Overview = {
  render: () => showcase(section({
    title: 'FeatureDemo',
    description: 'The stage beside the Features list. Download and history are drawn with the extension\'s own ' +
      'components and play as a loop of steps; privacy and upcoming are drawn once and move with CSS. The stage is ' +
      `inert: the picked feature's sentence says what it shows. ${REDUCED_MOTION}`
  }, appearances(scheme => column(
    example('Download · the link widget opens the folder picker and downloads to /YoLeo/Papers', demo(`overview-download-${scheme}`, 'download')),
    example('History · the Documents list sends a document gone from the tablet again', demo(`overview-history-${scheme}`, 'history')),
    example('Privacy · data goes to reMarkable and the website only', demo(`overview-privacy-${scheme}`, 'privacy')),
    example('Upcoming · comics, web pages to documents, and more', demo(`overview-upcoming-${scheme}`, 'upcoming'))))))
}

export const Playground = playground(FeatureDemoComponent, {
  args: { id: 'playground', demo: 'download' },
  frame: stage
})

export const Steps = {
  render: () => showcase(section({
    title: 'Steps',
    description: 'Each example starts at one step and plays on from there, back to the first after the last.'
  },
  group('Download', column(
    example('0 · ready, in /YoLeo', demo('steps-download-0', 'download', 0)),
    example('1 · the folder picker open', demo('steps-download-1', 'download', 1)),
    example('2 · Papers chosen (the still step)', demo('steps-download-2', 'download', 2)),
    example('3 · the card in /YoLeo/Papers', demo('steps-download-3', 'download', 3)),
    example('4 · starting', demo('steps-download-4', 'download', 4)),
    example('5 · started', demo('steps-download-5', 'download', 5)))),
  group('History', column(
    example('0 · gone from the tablet, with Send again (the still step)', demo('steps-history-0', 'history', 0)),
    example('1 · sending, in Downloads', demo('steps-history-1', 'history', 1)),
    example('2 · nearly sent', demo('steps-history-2', 'history', 2)),
    example('3 · back on the reMarkable', demo('steps-history-3', 'history', 3))))))
}
