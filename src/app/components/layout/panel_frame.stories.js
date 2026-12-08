import { html } from 'lit-html'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, examples, section, showcase } from '../../../../.storybook/showcase.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { ListComponent } from '../../../lib/ui_framework/components/list_component.js'
import { ProgressBarComponent } from '../../../lib/ui_framework/components/progress_bar_component.js'
import { SearchFilterBarComponent } from '../../../lib/ui_framework/components/search_filter_bar_component.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'
import { PanelFrameComponent } from './panel_frame_component.js'
import { SectionComponent } from './section_component.js'

export default { title: 'Layout/PanelFrame', parameters: { layout: 'fullscreen' } }

// The surfaces' sizes, which the browser sets: the popup's 480×600 (Q1) and a side panel 400px wide and 900px high.
// Never wider than the canvas; in appearances(), light and dark sit side by side from md up, each capped to half the
// window, so an Overview frame may draw narrower than its label says. The Popup and Side panel stories show the true size.
const POPUP = 'tw:w-[480px] tw:h-[600px] tw:max-w-[calc(100vw-6rem)]'
const SIDE_PANEL = 'tw:w-[400px] tw:h-[900px] tw:max-w-[calc(100vw-6rem)]'
const HALF = 'tw:md:max-w-[calc(50vw-5rem)]'
const SIZES = { popup: POPUP, sidePanel: SIDE_PANEL }

// Several frames on one page repeat what is once per page in the extension: a main, and the pinned block's name.
const SEVERAL_FRAMES = {
  a11y: { config: { rules: [{ id: 'landmark-no-duplicate-main', enabled: false }, { id: 'landmark-unique', enabled: false }] } }
}

// The five sections, in the rail's order: their names, icons and links.
const SECTIONS = [
  ['newDownload', 'New download', 'plus'],
  ['downloads', 'Downloads', 'list'],
  ['documents', 'Documents', 'file'],
  ['notices', 'Notices', 'bell'],
  ['configurations', 'Configurations', 'sliders']
]

/**
 * The rail's options, as the app layout passes them.
 *
 * @param {object} options
 * @param {string} options.name names the `<nav>`, so the rails on one page stay apart
 * @param {string} options.current the current section's key
 * @param {string} [options.cloudState]
 * @returns {object}
 */
const railOptions = ({ name, current, cloudState = 'connected' }) => ({
  values: { label: name, profileLabel: 'Profile and preferences' },
  slots: {
    avatar: { values: { name: 'Alberto Hernandez' } },
    items: SECTIONS.map(([key, label, icon]) => ({
      current: key === current,
      values: { label, icon, count: ['downloads', 'notices'].includes(key) ? 4 : 0 },
      attributes: { href: `#${key}` }
    })),
    cloudStatus: {
      values: {
        state: cloudState,
        label: cloudState === 'connected' ? 'reMarkable cloud: connected' : 'reMarkable cloud: not connected'
      }
    }
  }
})

const button = (label, options = {}) => ({ variant: 'invisible', ...options, slots: { default: label, ...options.slots } })
const menu = (...labels) => ({ slots: { groups: [{ slots: { items: labels.map(label => ({ slots: { default: label } })) } }] } })

/** Each section's header, as on its list board. */
const HEADERS = {
  newDownload: { slots: { title: 'New download' } },
  downloads: { values: { menuLabel: 'More' }, slots: { title: 'Downloads', buttons: [button('Select')], menu: menu('Remove finished downloads from the list') } },
  documents: { values: { menuLabel: 'More' }, slots: { title: 'Documents', buttons: [button('Select')], menu: menu('Remove gone documents from the list') } },
  notices: { values: { menuLabel: 'More' }, slots: { title: 'Notices', buttons: [button('Mark all as read'), button('Select')], menu: menu('Remove read notices…') } },
  configurations: {
    slots: { title: 'Configurations', buttons: [button('Select'), button('Add a site', { variant: 'default', slots: { leadingVisual: { values: { name: 'plus' } } } })] }
  }
}

const list = (label, rows) => ListComponent.render({ aria: { label }, slots: { items: rows.map(title => ({ slots: { default: title } })) } })

// Enough rows to overflow even the side panel's 900px, so the content can be scrolled under the header and the pinned block.
const DOWNLOADS = ['Annual report 2025', 'Quarterly letter, Q3', 'Field notes on reading', 'Attention Is All You Need',
  'A history of type', 'Reading list, December', 'Notes on the e-ink display', 'Board minutes, November',
  'Quarterly letter, Q2', 'Design systems in practice', 'The paper notebook, revisited', 'Annual report 2024',
  'On slow reading', 'Typesetting for small screens', 'Board minutes, October', 'Reading list, November',
  'Field notes on writing', 'Quarterly letter, Q1']

/**
 * Each section's content. Plain markup and base components stand in for the sections, whose tickets are not written yet:
 * the New download, Downloads, Documents, Notices and Configurations sections fill these.
 */
const CONTENTS = {
  newDownload: () => html`
    <div class="tw:flex tw:flex-col tw:gap-4 tw:px-8 tw:py-6">
      ${TextComponent.render({ size: 'large', weight: 'semibold', slots: { default: 'Attention Is All You Need' } })}
      ${TextComponent.render({ font: 'ui', size: 'small', tone: 'muted', slots: { default: 'PDF · 2.2 MB · 15 pages · arxiv.org' } })}
      ${ButtonComponent.render({ variant: 'primary', block: true, slots: { default: 'Download to reMarkable', leadingVisual: { values: { name: 'download' } } } })}
    </div>`,
  downloads: () => html`
    ${SearchFilterBarComponent.render({
      values: { searchLabel: 'Search downloads', filterLabel: 'Filter', clearLabel: 'Clear filters' },
      slots: { menu: menu('Failed', 'Finished') }
    })}
    ${list('Downloads', DOWNLOADS)}`,
  documents: () => list('Documents', ['Annual report 2025', 'Field notes on reading', 'Quarterly letter, Q3']),
  notices: () => list('Notices', ['Quarterly letter, Q3 failed', 'Annual report 2025 is on your reMarkable']),
  configurations: () => list('Configurations', ['Default', 'Papers', 'Books'])
}

const FOOTER = { values: { version: '0.1.0' }, slots: { default: 'Not an official reMarkable product' } }

// Ds01: the current download, pinned above the list. The Downloads section fills it.
const CURRENT_DOWNLOAD = {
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
 * The frame's render arguments for one section, which the frame holds in a Section.
 *
 * @param {object} options
 * @param {string} options.name names the rail
 * @param {string} [options.current] one of SECTIONS' keys
 * @param {'popup' | 'sidePanel'} [options.surface]
 * @param {object} [options.pinned] SidePanelPinnedArea options
 * @param {boolean} [options.connected]
 * @returns {object}
 */
const frameOptions = ({ name, current = 'downloads', surface = 'popup', pinned, connected = true }) => ({
  surface,
  slots: {
    rail: railOptions({ name, current, cloudState: connected ? 'connected' : 'notConnected' }),
    default: SectionComponent.render({
      surface,
      slots: { header: HEADERS[current], pinned, banner: connected ? null : NOT_CONNECTED, default: CONTENTS[current]() }
    }),
    footer: FOOTER
  }
})

/**
 * The frame in a box the surface's size, as the popup's or the side panel's body holds it.
 *
 * @param {unknown} frame what PanelFrame.render() returns
 * @param {string} size complete Tailwind width and height classes
 * @returns {import('lit-html').TemplateResult}
 */
const surface = (frame, size) => html`<div class="${size} tw:border tw:border-line">${frame}</div>`

const frame = (options, size = SIZES[options.surface ?? 'popup']) => surface(PanelFrameComponent.render(frameOptions(options)), size)

export const Overview = {
  parameters: SEVERAL_FRAMES,
  render: () => showcase(section({
    title: 'PanelFrame',
    description: 'The frame of the popup and the side panel: the navigation rail on the left, the current section on ' +
      'the right (a SectionComponent: its header, the pinned block in the side panel, then the content, which alone scrolls), ' +
      'and the footer across the bottom.'
  },
  // labels rather than group() headings: an h3 after the frame's h1 would skip a level
  appearances(appearance => column(
    example('Downloads · popup, 480×600 (Dp01)', frame({ name: `YoLeo · popup, ${appearance}` }, `${POPUP} ${HALF}`)),
    example('Downloads · side panel, 400×900, with the pinned block (Ds01)', frame({
      name: `YoLeo · side panel, ${appearance}`, surface: 'sidePanel', pinned: CURRENT_DOWNLOAD
    }, `${SIDE_PANEL} ${HALF}`))))))
}

const PLAYGROUND = frameOptions({ name: 'YoLeo' })

export const Playground = playground(PanelFrameComponent, {
  args: { slots: PLAYGROUND.slots },
  frame: (component, { surface: surfaceName }) => surface(component, SIZES[surfaceName])
})

export const Popup = {
  parameters: SEVERAL_FRAMES,
  render: () => showcase(section({
    title: 'Popup',
    description: 'Each section in the popup, at 480×600: the same rail and footer, the current section marked on the rail.'
  }, examples(...SECTIONS.map(([current, label]) => example(label, frame({ name: `YoLeo · ${label}`, current }))))))
}

export const SidePanel = {
  name: 'Side panel',
  parameters: SEVERAL_FRAMES,
  render: () => showcase(section({
    title: 'Side panel',
    description: 'The same frame at the side panel’s size, with the section’s pinned block between its header and ' +
      'the list when the section has one; the list scrolls under it.'
  }, examples(
    example('With the pinned block (Ds01)', frame({ name: 'YoLeo · with the pinned block', surface: 'sidePanel', pinned: CURRENT_DOWNLOAD })),
    example('Without it (Ds08)', frame({ name: 'YoLeo · without the pinned block', surface: 'sidePanel' })))))
}

export const NotConnected = {
  name: 'Not connected',
  parameters: SEVERAL_FRAMES,
  render: () => showcase(
    section({
      title: 'Not connected',
      description: 'The section’s banner, flush, at the top of the content, under the header: the first thing it shows, ' +
        'and it scrolls away with the list (Dp17).'
    }, appearances(appearance => frame({ name: `YoLeo · not connected, ${appearance}`, connected: false }, `${POPUP} ${HALF}`))),
    section({
      title: 'In the side panel',
      description: 'Under the pinned block too, which stays.'
    }, column(example('Not connected, with the pinned block', frame({
      name: 'YoLeo · side panel, not connected', surface: 'sidePanel', pinned: CURRENT_DOWNLOAD, connected: false
    })))))
}
