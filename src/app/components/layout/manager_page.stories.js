import { playground } from '../../../../.storybook/playground.js'
import { column, example, section, showcase } from '../../../../.storybook/showcase.js'
import { html, nothing } from '../../../lib/ui_framework/index.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { CardComponent } from '../../../lib/ui_framework/components/card_component.js'
import { EyebrowComponent } from '../../../lib/ui_framework/components/eyebrow_component.js'
import { HeadingComponent } from '../../../lib/ui_framework/components/heading_component.js'
import { LinkComponent } from '../../../lib/ui_framework/components/link_component.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'
import { ListDetailLayoutComponent } from './list_detail_layout_component.js'
import { ManagerPageComponent } from './manager_page_component.js'
import { SectionComponent } from './section_component.js'

export default { title: 'Layout/ManagerPage', parameters: { layout: 'fullscreen' } }

// Each page has its own main, unnamed like every page's. A Manager tab shows one page at a time, so mains repeat
// only because these stories put several pages on one canvas. (Each story's footers sit inside its section, so axe
// doesn't count them as page footers.)
const SEVERAL_PAGES = {
  a11y: {
    config: {
      rules: [
        { id: 'landmark-no-duplicate-main', enabled: false },
        { id: 'landmark-unique', enabled: false }
      ]
    }
  }
}

const icon = name => ({ values: { name } })

/** The five sections, with the icons the boards draw. */
const SECTIONS = [
  { key: 'newDownload', label: 'New download', icon: 'plus' },
  { key: 'downloads', label: 'Downloads', icon: 'list' },
  { key: 'documents', label: 'Documents', icon: 'file' },
  { key: 'notices', label: 'Notices', icon: 'bell' },
  { key: 'configurations', label: 'Configurations', icon: 'sliders' }
]

/** What is waiting in each section, as on Dm01: four running downloads, four unread notices. */
const COUNTS = { downloads: 4, notices: 4 }

/**
 * The bar of a section, one section current, as on Dm01.
 *
 * @param {string} current the current section's key
 * @param {string} name what tells this page's bar apart from the others' on the canvas
 * @param {'connected' | 'notConnected'} [cloudState]
 * @returns {object} TopBar options
 */
const sectionsBar = (current, name, cloudState = 'connected') => ({
  values: { label: `YoLeo, ${name}`, profileLabel: 'Profile and preferences' },
  slots: {
    tabs: SECTIONS.map(({ key, label, icon }) => ({
      values: { label, icon, count: COUNTS[key] ?? 0 },
      current: key === current,
      attributes: { href: `#${key}` }
    })),
    cloudStatus: {
      values: { state: cloudState, label: cloudState === 'connected' ? 'reMarkable cloud: connected' : 'reMarkable cloud: not connected' }
    },
    avatar: { values: { name: 'Alberto Hernandez' } }
  }
})

/**
 * The bar of the set-up wizard, as on PairP3.
 *
 * @param {string} name what tells this page's bar apart from the others' on the canvas
 * @returns {object} TopBar options
 */
const setupBar = name => ({
  mode: 'setup',
  values: { label: `YoLeo, ${name}` },
  slots: { setupTitle: 'Set up', help: { attributes: { href: '#help' }, slots: { default: 'Help with set-up' } } }
})

const select = { variant: 'invisible', slots: { default: 'Select' } }
const moreMenu = (...items) => ({ slots: { groups: [{ slots: { items: items.map(item => ({ slots: { default: item } })) } }] } })

/** Each section's header, with the buttons the boards draw. */
const HEADERS = {
  newDownload: { slots: { title: 'New download' } },
  downloads: { values: { menuLabel: 'More' }, slots: { title: 'Downloads', buttons: [select], menu: moreMenu('Clear finished downloads') } },
  documents: { values: { menuLabel: 'More' }, slots: { title: 'Documents', buttons: [select], menu: moreMenu('Refresh from the cloud') } },
  notices: {
    values: { menuLabel: 'More' },
    slots: { title: 'Notices', buttons: [{ variant: 'invisible', slots: { default: 'Mark all as read' } }, select], menu: moreMenu('Clear read notices') }
  },
  configurations: { slots: { title: 'Configurations', buttons: [select, { slots: { default: 'Add a site', leadingVisual: icon('plus') } }] } }
}

// The rows of each section's list, made-up content only. The sections' tickets (not written yet) fill the list
// column with SearchFilterBar (#216) and List; plain markup stands in for them here.
const ROWS = {
  newDownload: [['Annual report 2025', 'PDF · 4.8 MB · on this page'], ['Appendix A', 'PDF · 0.6 MB · on this page']],
  downloads: [
    ['Annual report 2025', 'example-corp.com/investors/annual-report-2025.pdf'],
    ['Attention is all you need', 'arxiv.org/pdf/1706.03762'],
    ['Quarterly letter, Q3', 'letters.example.org/2026/q3/quarterly-letter.pdf']
  ],
  documents: [['Attention is all you need', '/YoLeo/Papers'], ['The left hand of darkness', '/YoLeo/Books']],
  notices: [['Quarterly letter, Q3 could not be downloaded', 'Download failed · 10 min ago'], ['Slides from the talk is on your reMarkable', 'Downloaded · 2 h ago']],
  configurations: [['Default', '/YoLeo · PDF and EPUB'], ['arxiv.org', '/YoLeo/Papers to read · PDF only']]
}

/** What each section's pane says while nothing is chosen. */
const PLACEHOLDERS = {
  newDownload: { visual: icon('download'), heading: 'Pick a document or paste a link', description: 'Its preview, name and folder appear here, ready to send to your reMarkable.' },
  downloads: { visual: icon('list'), heading: 'Select a download', description: 'Its details and log appear here.' },
  documents: { visual: icon('file'), heading: 'Select a document', description: 'Its folder, size and pages appear here.' },
  notices: { visual: icon('bell'), heading: 'Select a notice', description: 'What happened and what you can do appear here.' },
  configurations: { visual: icon('sliders'), heading: 'Select a configuration', description: 'Its folder, size limit and formats appear here to edit.' }
}

/**
 * The section's content: the split, its list in plain markup, nothing chosen.
 *
 * @param {string} key the section's key
 * @returns {import('lit-html').TemplateResult}
 */
const content = key => ListDetailLayoutComponent.render({
  slots: {
    list: html`
      <ul class="tw:m-0 tw:list-none tw:p-0">
        ${ROWS[key].map(([title, line]) => html`
          <li class="tw:flex tw:flex-col tw:gap-0.5 tw:border-b tw:border-line tw:px-8 tw:py-4">
            ${TextComponent.render({ font: 'ui', weight: 'semibold', slots: { default: title } })}
            ${TextComponent.render({ font: 'ui', size: 'small', tone: 'muted', slots: { default: line } })}
          </li>`)}
      </ul>`,
    placeholder: { slots: PLACEHOLDERS[key] }
  }
})

const FOOTER = { values: { version: '0.1.0' }, slots: { default: 'Not an official reMarkable product' } }

/** The "Not connected" banner of every section (Q7), as the board's strip under the header says it. */
const NOT_CONNECTED = {
  variant: 'attention',
  slots: {
    heading: 'Not connected to the reMarkable cloud',
    description: 'Downloads are still read, then wait. They’re sent as soon as the connection is back.',
    leadingVisual: icon('cloud-off')
  }
}

/**
 * A section page's slots: the bar, the footer, and the section in a Section.
 *
 * @param {string} key the section's key
 * @param {string} name what tells this page apart from the others on the canvas
 * @param {object} [options]
 * @param {boolean} [options.connected]
 * @returns {object} ManagerPage slots
 */
const sectionSlots = (key, name, { connected = true } = {}) => ({
  topBar: sectionsBar(key, name, connected ? 'connected' : 'notConnected'),
  default: SectionComponent.render({
    surface: 'manager',
    slots: { header: HEADERS[key], banner: connected ? null : NOT_CONNECTED, default: content(key) }
  }),
  footer: FOOTER
})

/**
 * A plain set-up card, as PairP3 draws its frame: the step, the card's
 * heading, a sentence, and the step's actions. The pairing wizard's ticket
 * (not written yet) fills it with the code input.
 *
 * @param {string} prefix keeps the heading's id apart from the other pages'
 * @returns {import('lit-html').TemplateResult}
 */
const setupCard = prefix => CardComponent.render({
  tag: 'section',
  padding: 'spacious',
  classes: 'tw:w-[520px] tw:max-w-full tw:shadow-hard',
  aria: { labelledby: `${prefix}-setup-heading` },
  slots: {
    default: html`
      <div class="tw:flex tw:flex-col tw:gap-4">
        ${EyebrowComponent.render({ slots: { default: 'Step 1 of 3 · Pairing code' } })}
        ${HeadingComponent.render({ tag: 'h1', id: `${prefix}-setup-heading`, slots: { default: 'Connect YoLeo to your reMarkable' } })}
        ${TextComponent.render({ tone: 'muted', slots: { default: 'YoLeo sends documents to your tablet through your reMarkable account. Pair it once; you won’t need to do it again on this browser.' } })}
      </div>`,
    // The card's footer puts its actions at the end; the link goes back to the start, as on PairP3.
    footer: html`
      ${LinkComponent.render({ variant: 'muted', classes: 'tw:mr-auto', attributes: { href: '#no-account' }, slots: { default: 'I don’t have a reMarkable account' } })}
      ${ButtonComponent.render({ variant: 'primary', slots: { default: 'Connect' } })}`
  }
})

/**
 * The set-up page's slots.
 *
 * @param {string} name what tells this page apart from the others on the canvas
 * @param {string} prefix keeps the card's heading id apart from the other pages'
 * @returns {object} ManagerPage slots
 */
const setupSlots = (name, prefix) => ({ topBar: setupBar(name), default: setupCard(prefix), footer: FOOTER })

/**
 * A Manager tab at 1280×800, scrolling sideways on a narrower canvas rather
 * than squeezing the page. Its width leaves room for the story's padding, and
 * it is positioned so the page's visually hidden text stays inside it: the
 * canvas itself never scrolls.
 *
 * @param {unknown} page the ManagerPage
 * @param {'light' | 'dark'} [appearance] without one, the toolbar's Appearance
 * @returns {import('lit-html').TemplateResult}
 */
const screen = (page, appearance) => html`
  <div class="tw:relative tw:w-[min(1282px,calc(100vw-3rem))] tw:overflow-x-auto tw:border tw:border-line">
    <div data-appearance=${appearance ?? nothing} class="tw:h-[800px] tw:w-[1280px]">${page}</div>
  </div>`

const APPEARANCES = [['light', 'Light'], ['dark', 'Dark']]

export const Overview = {
  parameters: SEVERAL_PAGES,
  render: () => showcase(section({
    title: 'ManagerPage',
    description: 'The frame of the Manager: the TopBar, a centred 1120px column with the large section header and the section\'s content, and the footer. During set-up, the wizard\'s card centred on a sunk background instead.'
  }, column(...APPEARANCES.flatMap(([appearance, label]) => [
    example(`Downloads · Dm01 · ${label}`, screen(ManagerPageComponent.render({ slots: sectionSlots('downloads', `Downloads, ${appearance}`) }), appearance)),
    example(`Set-up · PairP3 · ${label}`, screen(ManagerPageComponent.render({ mode: 'setup', slots: setupSlots(`set-up, ${appearance}`, `overview-${appearance}`) }), appearance))
  ]))))
}

const basePlayground = playground(ManagerPageComponent, {
  args: { slots: sectionSlots('downloads', 'playground') },
  frame: page => screen(page)
})

export const Playground = {
  ...basePlayground,
  // The slots control holds a section page's; set-up needs its own bar and card, so switching the mode
  // to set-up shows the set-up page's slots instead.
  render: args => basePlayground.render(args.mode === 'setup' ? { ...args, slots: setupSlots('playground', 'playground') } : args)
}

export const Sections = {
  parameters: SEVERAL_PAGES,
  render: () => showcase(section({
    title: 'Sections',
    description: 'Every section in the same frame: only the header\'s title and buttons and the content change. Plain lists stand in for the sections\' content, which their tickets fill.'
  }, column(...SECTIONS.map(({ key, label }) =>
    example(label, screen(ManagerPageComponent.render({ slots: sectionSlots(key, label) }))))
  )))
}

export const NotConnected = {
  name: 'Not connected',
  parameters: SEVERAL_PAGES,
  render: () => showcase(section({
    title: 'Not connected',
    description: 'While YoLeo can\'t reach the reMarkable cloud, the banner sits flush under the header in every section, Configurations included, and the content takes the height left.'
  }, column(
    ...APPEARANCES.map(([appearance, label]) => example(`Downloads · ${label}`,
      screen(ManagerPageComponent.render({ slots: sectionSlots('downloads', `Downloads not connected, ${appearance}`, { connected: false }) }), appearance))),
    example('Configurations · Light',
      screen(ManagerPageComponent.render({ slots: sectionSlots('configurations', 'Configurations not connected', { connected: false }) }), 'light'))
  )))
}

export const SetUp = {
  name: 'Set-up',
  parameters: SEVERAL_PAGES,
  render: () => showcase(section({
    title: 'Set-up',
    description: 'Before YoLeo is paired there is no section to show: the TopBar in its set-up mode, the wizard\'s card centred on the sunk background, and the footer, as on PairP3.'
  }, column(...APPEARANCES.map(([appearance, label]) =>
    example(`PairP3 · ${label}`, screen(ManagerPageComponent.render({ mode: 'setup', slots: setupSlots(`set-up, ${appearance}`, `setup-${appearance}`) }), appearance))))))
}
