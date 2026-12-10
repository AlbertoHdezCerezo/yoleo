import { playground } from '../../.storybook/playground.js'
import { column, example, section, showcase } from '../../.storybook/showcase.js'
import { HeroDemoComponent } from './hero_demo_component.js'

export default { title: 'Webpage/HeroDemo', parameters: { layout: 'fullscreen' } }

// What Downloads.Preview gives the card once it has read the demo's document, so a step past the first shows the
// card ready at once. Live, the demo asks for it as the card opens, and the script answers.
const PREVIEW = {
  url: 'https://arxiv.org/pdf/Attention%20Is%20All%20You%20Need.pdf',
  site: 'arxiv.org',
  format: 'pdf',
  title: null,
  fileName: null,
  author: null,
  size: 2_215_244,
  pages: null,
  name: 'Attention Is All You Need',
  folderPath: '/YoLeo/Papers',
  checks: []
}

const STEPS = ['Find a link', 'Click the mark', 'Check the folder', 'Download', 'On your reMarkable']

// Each step's card is a form landmark named by the document's title, and axe wants every landmark's name to be
// unique on the page. The site shows one demo, so the names repeat only because these stories show several.
const SEVERAL_DEMOS = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } }

const PHONES = 'Below 768px the rail shows the numbers and the current step’s name, and the callout sits under the window.'

export const Overview = {
  render: () => showcase(section({
    title: 'HeroDemo',
    description: 'The guided demo in the landing page’s hero: the extension’s own LinkMark and WidgetCard send a ' +
      'document in five steps, one at a time, as the reader moves on with the rail, the callout, the mark or the ' +
      'card’s Download button. The card asks Downloads.Preview for the document, which answers from a script. ' +
      'Nothing plays by itself. ' + PHONES
  }, example('From the first step', HeroDemoComponent.render({ id: 'overview-demo' }))))
}

export const Playground = playground(HeroDemoComponent, {
  args: { id: 'playground-demo', preview: PREVIEW },
  argTypes: { step: { control: { type: 'range', min: 0, max: STEPS.length - 1, step: 1 } } }
})

export const Steps = {
  parameters: SEVERAL_DEMOS,
  render: () => showcase(section({
    title: 'Steps',
    description: 'Each step as it opens, the document already read: the mark on the page; the card; the folder ' +
      'ringed; Download ringed; the download started and the reMarkable sliding in, with a link to the stores.'
  }, column(...STEPS.map((label, step) => example(`${step + 1} · ${label}`,
    HeroDemoComponent.render({ id: `step-${step}-demo`, values: { step, preview: PREVIEW } }))))))
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'The card on its last step in the dark appearance: the theme’s tokens, nothing of its own.'
  }, HeroDemoComponent.render({ id: 'dark-demo', values: { step: 4, preview: PREVIEW } })))
}
