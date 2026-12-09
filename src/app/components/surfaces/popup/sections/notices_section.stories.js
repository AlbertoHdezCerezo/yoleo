import { section, showcase } from '../../../../../../.storybook/showcase.js'
import { idOf, mock, openedNoticesSettle, sectionStories, view } from '../../../notices/notices_section_stories.js'
import { NoticesSectionComponent } from './notices_section_component.js'

export default { title: 'Surfaces/Popup/Sections/NoticesSection', parameters: { layout: 'fullscreen' } }

// one export per story: Storybook indexes only named `export const` stories
const shared = sectionStories(NoticesSectionComponent, 'Popup')
export const Overview = shared.Overview
export const Playground = shared.Playground
export const Loading = shared.Loading
export const CouldNotLoad = shared.CouldNotLoad
export const Empty = shared.Empty
export const UnreadOnlyWithASearch = shared.UnreadOnlyWithASearch
export const NoResults = shared.NoResults
export const AllRead = shared.AllRead
export const RemoveAll = shared.RemoveAll
export const ANewNotice = shared.ANewNotice
export const NotConnected = shared.NotConnected
export const CheckingTheConnection = shared.CheckingTheConnection
export const LongTexts = shared.LongTexts

export const OpenNotice = {
  name: 'An open notice',
  parameters: { applicationContext: mock() },
  play: openedNoticesSettle,
  render: (_, { loaded }) => showcase(section({
    title: 'An open notice',
    description: 'An open notice is the popup\'s drill-in: "Notice" with Back, then its details, in the timeline\'s place (decision 5).'
  }, view(NoticesSectionComponent, { values: { item: idOf(loaded, 'failed') } })))
}
