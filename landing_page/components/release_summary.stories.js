import { playground } from '../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../.storybook/showcase.js'
import { ReleaseSummaryComponent } from './release_summary_component.js'

export default { title: 'Webpage/ReleaseSummary', parameters: { layout: 'fullscreen' } }

// A release as the build hands it to the page: its notes already HTML.
const RELEASE = {
  version: '1.0.0',
  id: 'release-1.0.0',
  title: 'First public version',
  date: '2026-12-08',
  highlights: ['Two-click downloads from any page', 'A folder per website', 'Size and format checks'],
  html: '<p>Thanks to everyone who tried the beta.</p>'
}

export const Overview = {
  render: () => showcase(section({
    title: 'ReleaseSummary',
    description: 'A release in a list of them: its version, date and what it is, and its highlights. On the Bitácora’s index its notes follow (showsNotes); the landing page leaves them out.'
  }, appearances((appearance) => column(
    example('Highlights', ReleaseSummaryComponent.render({ id: `${appearance}-highlights`, values: { release: RELEASE } })),
    example('With its notes', ReleaseSummaryComponent.render({ id: `${appearance}-notes`, values: { release: RELEASE, showsNotes: true } }))
  ))))
}

export const Playground = playground(ReleaseSummaryComponent, { args: { release: RELEASE } })
