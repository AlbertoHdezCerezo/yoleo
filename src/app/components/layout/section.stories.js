import { html } from 'lit-html'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../../../.storybook/showcase.js'
import { ListComponent } from '../../../lib/ui_framework/components/list_component.js'
import { ProgressBarComponent } from '../../../lib/ui_framework/components/progress_bar_component.js'
import { SearchFilterBarComponent } from '../../../lib/ui_framework/components/search_filter_bar_component.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'
import { SectionComponent } from './section_component.js'

export default { title: 'Layout/Section', parameters: { layout: 'fullscreen' } }

// A section fills the frame's main: these boxes stand in for it, at the popup's, the side panel's and the Manager's
// content sizes, never wider than the canvas.
const SIZES = {
  popup: 'tw:w-[min(400px,calc(100vw-3rem))] tw:h-[520px]',
  sidePanel: 'tw:w-[min(330px,calc(100vw-3rem))] tw:h-[700px]',
  manager: 'tw:w-[min(1120px,calc(100vw-3rem))] tw:h-[480px]'
}

const button = (label, options = {}) => ({ variant: 'invisible', ...options, slots: { default: label, ...options.slots } })
const menu = (...labels) => ({ slots: { groups: [{ slots: { items: labels.map(label => ({ slots: { default: label } })) } }] } })

const HEADER = { values: { menuLabel: 'More' }, slots: { title: 'Downloads', buttons: [button('Select')], menu: menu('Remove finished downloads from the list') } }

// A short list, so nothing overflows the box: a row scrolled out of view would sit over the canvas, not the section.
const ROWS = ['Annual report 2025', 'Quarterly letter, Q3', 'Field notes on reading', 'Attention Is All You Need']
// The search bar on top, as in Downloads, then the list: the scrolling content always holds something to focus.
const content = label => html`
  ${SearchFilterBarComponent.render({
    values: { searchLabel: `Search ${label}`, filterLabel: 'Filter', clearLabel: 'Clear filters' },
    slots: { menu: menu('Failed', 'Finished') }
  })}
  ${ListComponent.render({ aria: { label }, slots: { items: ROWS.map(title => ({ slots: { default: title } })) } })}`

// Ds01: the current download, pinned above the list. The Downloads section fills it.
const PINNED = {
  slots: {
    eyebrow: 'Now',
    default: html`
      <div class="tw:flex tw:flex-col tw:gap-2">
        ${TextComponent.render({ size: 'large', weight: 'semibold', slots: { default: 'Annual report 2025' } })}
        ${TextComponent.render({ font: 'ui', size: 'small', tone: 'muted', slots: { default: 'Sending · 3.1 of 4.8 MB' } })}
        ${ProgressBarComponent.render({ size: 'small', values: { value: 64, label: 'Sending' } })}
      </div>`
  }
}

// Dp17: there when the section opens, so not announced.
const NOT_CONNECTED = {
  variant: 'attention',
  slots: {
    heading: 'Not connected to the reMarkable cloud',
    description: 'Downloads wait here and start once YoLeo can reach it again.',
    leadingVisual: { values: { name: 'cloud-off' } }
  }
}

/**
 * A section in a box the size of the frame's main on its surface.
 *
 * @param {object} options
 * @param {'popup' | 'sidePanel' | 'manager'} [options.surface]
 * @param {string} options.name tells the lists on one canvas apart
 * @param {boolean} [options.pinned] the side panel's pinned block
 * @param {boolean} [options.connected]
 * @returns {import('lit-html').TemplateResult}
 */
const box = ({ surface = 'popup', name, pinned = false, connected = true }) => html`
  <div class="${SIZES[surface]} tw:max-w-full tw:flex tw:flex-col tw:bg-page tw:text-ink tw:border tw:border-line">
    ${SectionComponent.render({
      surface,
      slots: { header: HEADER, pinned: pinned ? PINNED : null, banner: connected ? null : NOT_CONNECTED, default: content(name) }
    })}
  </div>`

// Several sections on one canvas repeat what is once per page: the pinned block's name and the banner's.
const SEVERAL_SECTIONS = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } }

export const Overview = {
  parameters: SEVERAL_SECTIONS,
  render: () => showcase(section({
    title: 'Section',
    description: 'What every section draws inside the page’s frame: its header, the pinned block in the side panel, ' +
      'the “Not connected” banner when there is one, and its content. In the popup and the side panel only the ' +
      'content scrolls; in the Manager the header is large and the content fills the height left.'
  },
  // labels rather than group() headings: an h3 after the section's h1 would skip a level
  appearances(appearance => column(
    example('Popup', box({ name: `Downloads, popup, ${appearance}` })),
    example('Side panel, with the pinned block (Ds01)', box({ surface: 'sidePanel', name: `Downloads, side panel, ${appearance}`, pinned: true })),
    example('Manager', box({ surface: 'manager', name: `Downloads, Manager, ${appearance}` }))))))
}

export const Playground = playground(SectionComponent, {
  args: { slots: { header: HEADER, default: content('Downloads') } },
  frame: (component, { surface }) => html`<div class="${SIZES[surface ?? 'popup']} tw:flex tw:flex-col tw:bg-page tw:border tw:border-line">${component}</div>`
})

export const NotConnected = {
  name: 'Not connected',
  parameters: SEVERAL_SECTIONS,
  render: () => showcase(section({
    title: 'Not connected',
    description: 'The banner, flush: at the top of the content in the popup and the side panel, under the pinned ' +
      'block, scrolling away with the list (Dp17); right under the large header in the Manager.'
  }, column(
    example('Side panel, with the pinned block', box({ surface: 'sidePanel', name: 'Downloads, side panel, not connected', pinned: true, connected: false })),
    example('Manager', box({ surface: 'manager', name: 'Downloads, Manager, not connected', connected: false })))))
}
