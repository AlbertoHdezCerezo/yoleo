import { playground } from '../../.storybook/playground.js'
import { appearances, section, showcase } from '../../.storybook/showcase.js'
import { PostSummaryComponent } from './post_summary_component.js'

export default { title: 'Webpage/PostSummary', parameters: { layout: 'fullscreen' } }

// A post as the build hands it to the page.
const POST = {
  slug: 'why-yoleo-exists',
  path: 'bitacora/why-yoleo-exists/',
  title: 'Why YoLeo exists',
  date: '2026-12-01',
  lede: 'Printing papers to read them on a tablet felt backwards. How a small annoyance became a browser extension.',
  tags: ['story', 'remarkable-cloud'],
  html: '<p>The reMarkable is the best place I know to read a paper with a pen in hand.</p>',
  sections: [],
  readingMinutes: 5
}

export const Overview = {
  render: () => showcase(section({
    title: 'PostSummary',
    description: 'A post in a list of them: its date and reading time, its title leading to its page, its lede and its tags. A rule parts it from the next.'
  }, appearances(() => PostSummaryComponent.render({ values: { post: POST, level: 3 } }))))
}

export const Playground = playground(PostSummaryComponent, { args: { post: POST } })
