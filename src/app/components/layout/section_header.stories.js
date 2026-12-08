import { html } from 'lit-html'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../../../.storybook/showcase.js'
import { SectionHeaderComponent } from './section_header_component.js'

export default { title: 'Layout/SectionHeader', parameters: { layout: 'fullscreen' } }

const button = (label, options = {}) => ({ variant: 'invisible', ...options, slots: { default: label, ...options.slots } })
const MARK_ALL_AS_READ = button('Mark all as read')
// Add a site is the one boxed button, as on Cp01
const ADD_A_SITE = button('Add a site', { variant: 'default', slots: { leadingVisual: { values: { name: 'plus' } } } })

const menu = (...labels) => ({ slots: { groups: [{ slots: { items: labels.map(label => ({ slots: { default: label } })) } }] } })
// Notices' More menu as on Ns03; Documents' as on Os05, without the trash, which is out
const NOTICES_MORE = menu('Remove read notices…', 'Keep notices for 30 days')
const DOCUMENTS_MORE = menu('Remove gone documents from the list')
// No board draws the Downloads More menu open: a stand-in item until its view's ticket
const DOWNLOADS_MORE = menu('Remove finished downloads from the list')

/** Each section's header, as on its list board. */
const SECTIONS = {
  downloads: { values: { menuLabel: 'More' }, slots: { title: 'Downloads', menu: DOWNLOADS_MORE } },
  documents: { values: { menuLabel: 'More' }, slots: { title: 'Documents', menu: DOCUMENTS_MORE } },
  notices: { values: { menuLabel: 'More' }, slots: { title: 'Notices', buttons: [MARK_ALL_AS_READ], menu: NOTICES_MORE } },
  configurations: { slots: { title: 'Configurations', buttons: [ADD_A_SITE] } },
  newDownload: { slots: { title: 'New download' } }
}

// Pane widths, never wider than the canvas: the popup's 480px, the Manager's content, and, in the
// Overview, half the window each from md up, where light and dark sit side by side.
const POPUP = 'tw:w-[min(480px,calc(100vw-3rem))]'
const MANAGER = 'tw:w-[min(720px,calc(100vw-3rem))]'
const HALF = 'tw:w-[min(720px,calc(100vw-5.5rem))] tw:md:w-[min(720px,calc(50vw-5rem))]'

/**
 * A header on the section's surface.
 *
 * @param {import('lit-html').TemplateResult} header
 * @param {string} [width] the pane's width classes
 * @returns {import('lit-html').TemplateResult}
 */
const pane = (header, width = POPUP) => html`<div class="${width} tw:bg-page tw:border tw:border-line">${header}</div>`

/**
 * A large header on the Manager's page, which has its own side padding.
 *
 * @param {import('lit-html').TemplateResult} header
 * @param {string} [width] the pane's width classes
 * @returns {import('lit-html').TemplateResult}
 */
const managerPane = (header, width = MANAGER) => pane(html`<div class="tw:px-8">${header}</div>`, width)

export const Overview = {
  render: () => showcase(section(
    { title: 'SectionHeader', description: 'The bar on top of every section: its title, then its buttons and More menu at the end. Small in the popup and the side panel, large in the Manager.' },
    // labels rather than group() headings: an h3 after the header's h1 would skip a level
    appearances(() => column(
      example('Popup and side panel · small', pane(SectionHeaderComponent.render(SECTIONS.downloads), `${HALF} tw:max-w-[480px]`)),
      example('Manager · large', managerPane(SectionHeaderComponent.render({ ...SECTIONS.downloads, size: 'large' }), HALF))))))
}

export const Playground = playground(SectionHeaderComponent, {
  args: { menuLabel: 'More', slots: SECTIONS.downloads.slots },
  frame: (header, { size }) => size === 'large' ? managerPane(header) : pane(header)
})

export const Sections = {
  render: () => showcase(section(
    { title: 'Sections', description: 'Each section\'s header in the popup: More in Downloads and Documents, Mark all as read before it in Notices, a boxed Add a site in Configurations, the title alone in New download. Select is not in the header: it is on the count bar over each list.' },
    column(
      example('Downloads · Dp01', pane(SectionHeaderComponent.render(SECTIONS.downloads))),
      example('Documents', pane(SectionHeaderComponent.render(SECTIONS.documents))),
      example('Notices · Np01', pane(SectionHeaderComponent.render(SECTIONS.notices))),
      example('Configurations · Cp01', pane(SectionHeaderComponent.render(SECTIONS.configurations))),
      example('New download · Fn01', pane(SectionHeaderComponent.render(SECTIONS.newDownload))))))
}

export const Selecting = {
  render: () => showcase(section(
    { title: 'Selecting', description: 'In select mode the view passes neither the section\'s buttons nor its More menu, so nothing in the header acts beside the batch: the count bar\'s Cancel and the selection panel end it.' },
    column(
      example('Downloads, selecting · popup', pane(SectionHeaderComponent.render({ slots: { title: 'Downloads' } }))),
      example('Configurations, selecting · Manager', managerPane(SectionHeaderComponent.render({ size: 'large', slots: { title: 'Configurations' } }))))))
}

export const DrillIn = {
  name: 'Drill-in',
  render: () => showcase(section(
    { title: 'Drill-in', description: 'An item opened in place gets a Back button before its title, named after where it goes.' },
    column(
      example('Details and log · Dp19', pane(SectionHeaderComponent.render({ slots: { title: 'Details and log', back: { values: { label: 'Back to downloads' } } } }))),
      example('A document\'s details', pane(SectionHeaderComponent.render({ slots: { title: 'Details', back: { values: { label: 'Back to documents' } } } }))))))
}

export const Manager = {
  render: () => showcase(section(
    { title: 'Manager', description: 'In the Manager the header is 80px high, with a 30px title in the content font, its items on a 2px rule.' },
    column(
      example('Downloads · Dm01', managerPane(SectionHeaderComponent.render({ ...SECTIONS.downloads, size: 'large' }))),
      example('Notices', managerPane(SectionHeaderComponent.render({ ...SECTIONS.notices, size: 'large' }))),
      example('Configurations', managerPane(SectionHeaderComponent.render({ ...SECTIONS.configurations, size: 'large' }))))))
}
