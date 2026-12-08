import { html } from 'lit-html'
import { playground } from '../../../../.storybook/playground.js'
import { column, example, group, section, showcase } from '../../../../.storybook/showcase.js'
import { TopBarComponent } from './top_bar_component.js'

export default { title: 'Layout/TopBar', parameters: { layout: 'fullscreen' } }

const NAME = 'Alberto Hernandez'

/** The five sections, with the icons the boards draw. */
const SECTIONS = [
  { key: 'newDownload', label: 'New download', icon: 'plus', href: '#new-download' },
  { key: 'downloads', label: 'Downloads', icon: 'list', href: '#downloads' },
  { key: 'documents', label: 'Documents', icon: 'file', href: '#documents' },
  { key: 'notices', label: 'Notices', icon: 'bell', href: '#notices' },
  { key: 'configurations', label: 'Configurations', icon: 'sliders', href: '#configurations' }
]

/** What is waiting in each section, as on Dm01: four running downloads, four unread notices. */
const COUNTS = { downloads: 4, notices: 4 }

/**
 * The tabs, one section current.
 *
 * @param {string} current the current section's key
 * @param {Record<string, number>} [counts] counts by section key
 * @returns {object[]} TopBarTab options
 */
const tabs = (current, counts = COUNTS) => SECTIONS.map(({ key, label, icon, href }) => ({
  values: { label, icon, count: counts[key] ?? 0 },
  current: key === current,
  attributes: { href }
}))

/**
 * The bar of an section, as on Dm01 and Mx01.
 *
 * @param {string} current the current section's key
 * @param {Record<string, number>} [counts]
 * @returns {object} TopBar options
 */
const sections = (current, counts) => ({
  values: { label: 'YoLeo', profileLabel: 'Profile and preferences' },
  slots: {
    tabs: tabs(current, counts),
    cloudStatus: { values: { state: 'connected', label: 'reMarkable cloud: connected' } },
    avatar: { values: { name: NAME } }
  }
})

/**
 * The bar with a name of its own: a story shows several, and each landmark
 * on a page needs a different name.
 *
 * @param {object} bar TopBar options
 * @param {string} name what tells this bar apart
 * @returns {object} TopBar options
 */
const named = (bar, name) => ({ ...bar, values: { ...bar.values, label: `YoLeo, ${name}` } })

/**
 * The bar with its tabs as buttons, for a view that switches sections with a
 * press rather than a link: the same look.
 *
 * @param {object} bar TopBar options
 * @returns {object} TopBar options
 */
const withButtonTabs = bar => ({
  ...bar,
  slots: { ...bar.slots, tabs: bar.slots.tabs.map(({ attributes, ...tab }) => ({ ...tab, tag: 'button' })) }
})

/** The bar of the set-up wizard, as on PairP3. */
const SETUP = {
  mode: 'setup',
  values: { label: 'YoLeo' },
  slots: { setupTitle: 'Set up', help: { attributes: { href: '#help' }, slots: { default: 'Help with set-up' } } }
}

/**
 * The bar at the Manager's 1280px, on the page, scrolling sideways in a
 * narrower canvas rather than squeezing the tabs. Its width leaves room for
 * the story's and the panel's padding, so the page itself never scrolls.
 *
 * @param {import('lit-html').TemplateResult} bar
 * @returns {import('lit-html').TemplateResult}
 */
const manager = bar => html`
  <div class="tw:w-[min(1282px,calc(100vw-6rem))] tw:overflow-x-auto tw:border tw:border-line">
    <div class="tw:w-[1280px] tw:h-24 tw:bg-page">${bar}</div>
  </div>`

/**
 * One appearance's panel, stacked rather than side by side: each bar is the
 * Manager's full width.
 *
 * @param {'light' | 'dark'} appearance
 * @param {...unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const panel = (appearance, ...content) => html`
  <div data-appearance=${appearance} class="tw:flex tw:flex-col tw:gap-4 tw:border tw:border-line tw:bg-page tw:p-5 tw:text-ink">
    <p class="tw:m-0 tw:text-xs tw:font-semibold tw:uppercase tw:tracking-wide tw:text-ink-muted">${appearance === 'light' ? 'Light' : 'Dark'}</p>
    ${content}
  </div>`

const bothAppearances = content => column(...['light', 'dark'].map(appearance => panel(appearance, content(appearance))))

export const Overview = {
  render: () => showcase(section(
    { title: 'TopBar', description: 'The Manager\'s navigation across the top: the wordmark, the five sections as tabs with their counters, the cloud status and the avatar that opens the profile. During set-up, only the wordmark, "Set up" and a help link.' },
    bothAppearances(appearance => column(
      example('Sections · Downloads current · Dm01', manager(TopBarComponent.render(named(sections('downloads'), `sections, ${appearance}`)))),
      example('Set-up · PairP3', manager(TopBarComponent.render(named(SETUP, `set-up, ${appearance}`))))))))
}

export const Playground = playground(TopBarComponent, {
  // Both modes' slots, so switching the mode shows the other bar; each mode reads only its own.
  args: { label: 'YoLeo', profileLabel: 'Profile and preferences', slots: { ...sections('downloads').slots, ...SETUP.slots } },
  frame: bar => manager(bar)
})

export const CurrentArea = {
  name: 'Current section',
  render: () => showcase(section(
    { title: 'Current section', description: 'Each section current: in ink, underlined the bar\'s full height and marked as the current page. The counters say what is waiting in Downloads and Notices, and leave when there is nothing. A view that switches sections with a press gets buttons that look the same.' },
    group('With counters', column(...SECTIONS.map(({ key, label }) =>
      example(`${label} · Downloads 4, Notices 4`, manager(TopBarComponent.render(named(sections(key), `${label} current, with counters`))))))),
    group('Without counters', column(...SECTIONS.map(({ key, label }) =>
      example(label, manager(TopBarComponent.render(named(sections(key, {}), `${label} current, without counters`))))))),
    group('As buttons', example('Downloads current · buttons instead of links',
      manager(TopBarComponent.render(named(withButtonTabs(sections('downloads')), 'tabs as buttons')))))))
}

export const SetUp = {
  name: 'Set-up',
  render: () => showcase(section(
    { title: 'Set-up', description: 'While YoLeo is not yet paired there is nowhere else to go: the wordmark, the muted "Set up" title and the "Help with set-up" link at the far end, as on PairP3.' },
    bothAppearances(appearance => example('PairP3', manager(TopBarComponent.render(named(SETUP, appearance)))))))
}
