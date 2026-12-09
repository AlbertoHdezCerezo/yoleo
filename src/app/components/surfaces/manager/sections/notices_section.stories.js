import { section, showcase } from '../../../../../../.storybook/showcase.js'
import { idOf, mock, openedNoticesSettle, sectionStories, view } from '../../../notices/notices_section_stories.js'
import { NoticesSectionComponent } from './notices_section_component.js'

export default { title: 'Surfaces/Manager/Sections/NoticesSection', parameters: { layout: 'fullscreen' } }

// one export per story: Storybook indexes only named `export const` stories
const shared = sectionStories(NoticesSectionComponent, 'Manager')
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
    description: 'The timeline on the left, the open notice on the right, at most 640px wide; its entry is current (Nm01).'
  }, view(NoticesSectionComponent, { values: { item: idOf(loaded, 'failed') } })))
}
