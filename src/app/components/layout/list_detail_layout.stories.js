import { playground } from '../../../../.storybook/playground.js'
import { group, section, showcase } from '../../../../.storybook/showcase.js'
import { html } from '../../../lib/ui_framework/index.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { DescriptionListComponent } from '../../../lib/ui_framework/components/description_list_component.js'
import { HeadingComponent } from '../../../lib/ui_framework/components/heading_component.js'
import { ListComponent } from '../../../lib/ui_framework/components/list_component.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'
import { ListDetailLayoutComponent } from './list_detail_layout_component.js'

export default { title: 'Layout/ListDetailLayout', parameters: { layout: 'fullscreen' } }

const icon = name => ({ values: { name } })
const line = (name, text) => ({ slots: { icon: icon(name), default: text } })

/** A row's ⋯ menu, as on Dm01, its trigger described by the row's title. */
const rowMenu = id => ({
  values: { align: 'end' },
  slots: {
    iconButton: { variant: 'invisible', size: 'small', values: { label: 'More actions' }, slots: { icon: icon('more') }, aria: { describedby: `${id}-title` } },
    groups: [{ slots: { items: [{ slots: { default: 'Open the link', leadingVisual: icon('external') } }] } }]
  }
})

// The rows of each section's list, as the screens draw them. Made-up content only; `prefix` keeps ids apart.
const DOWNLOADS = [
  ['report', 'Annual report 2025', 'example-corp.com/investors/annual-report-2025.pdf', 'PDF · 4.8 MB · /YoLeo'],
  ['attention', 'Attention is all you need', 'arxiv.org/pdf/1706.03762', 'PDF · 2.2 MB · /YoLeo/Papers'],
  ['letter', 'Quarterly letter, Q3', 'letters.example.org/2026/q3/quarterly-letter.pdf', 'PDF · 1.1 MB · /YoLeo'],
  ['slides', 'Slides from the talk', 'speakerdeck.example.com/talks/attention/slides.pdf', 'PDF · 12 pages · /YoLeo/Talks']
]
const DOCUMENTS = [
  ['papers', 'Attention is all you need', '/YoLeo/Papers', 'PDF · 2.1 MB · 15 pages'],
  ['novel', 'The left hand of darkness', '/YoLeo/Books', 'EPUB · 1.2 MB · 304 pages']
]
const NOTICES = [
  ['failed', 'Quarterly letter, Q3 could not be downloaded', 'Download failed · 10 min ago'],
  ['sent', 'Slides from the talk is on your reMarkable', 'Downloaded · 2 h ago']
]
const CONFIGURATIONS = [
  ['default', 'Default', '/YoLeo', 'PDF and EPUB · No limit'],
  ['arxiv', 'arxiv.org', '/YoLeo/Papers to read/2026', 'PDF only · 20 MB'],
  ['gutenberg', 'gutenberg.org', '/Books', 'EPUB only · No limit']
]

const downloadRows = (prefix, rows, current) => rows.map(([key, title, link, facts]) => ({
  id: `${prefix}-${key}`,
  current: key === current,
  slots: { default: title, descriptions: [line('link', link), line('file', facts)], trailingMenu: rowMenu(`${prefix}-${key}`) }
}))

/** The list column's content: in the views, SearchFilterBar (#216) above the section's list; here only the list. */
const list = (label, items) => ListComponent.render({ aria: { label }, slots: { items } })

const downloads = (prefix, current) => list('Downloads', downloadRows(prefix, DOWNLOADS, current))
const documents = prefix => list('Documents', DOCUMENTS.map(([key, title, folder, facts]) => ({
  id: `${prefix}-${key}`,
  slots: { default: title, descriptions: [line('folder', folder), line('file', facts)], trailingMenu: rowMenu(`${prefix}-${key}`) }
})))
const notices = prefix => list('Notices', NOTICES.map(([key, title, kind]) => ({
  id: `${prefix}-${key}`,
  slots: { default: title, descriptions: [line('bell', kind)], trailingMenu: rowMenu(`${prefix}-${key}`) }
})))
const configurations = prefix => list('Configurations', CONFIGURATIONS.map(([key, site, folder, formats]) => ({
  id: `${prefix}-${key}`,
  values: { interactive: true },
  slots: {
    default: site,
    leadingVisual: icon(key === 'default' ? 'star' : 'globe'),
    trailingVisual: icon('chevron-right'),
    descriptions: [line('folder', folder), line('file', formats)]
  }
})))

// What each section's pane says while nothing is chosen.
const PLACEHOLDERS = {
  downloads: { visual: icon('list'), heading: 'Select a download', description: 'Its details and log appear here.' },
  documents: { visual: icon('file'), heading: 'Select a document', description: 'Its folder, size and pages appear here.' },
  notices: { visual: icon('bell'), heading: 'Select a notice', description: 'What happened and what you can do appear here.' },
  configurations: { visual: icon('sliders'), heading: 'Select a configuration', description: 'Its folder, size limit and formats appear here to edit.' },
  newDownload: { visual: icon('download'), heading: 'Pick a document or paste a link', description: 'Its preview, name and folder appear here, ready to send to your reMarkable.' }
}
const placeholder = section => ({ slots: PLACEHOLDERS[section] })

/**
 * The open download's details, as Dm01 draws them. Stands in for the
 * Downloads view's details (DownloadDetails, a view ticket not written yet).
 *
 * @param {number} [logLines] how many lines its log has, for a pane that scrolls
 */
const downloadDetails = (logLines = 3) => html`
  <div class="tw:flex tw:flex-col tw:gap-6">
    <div class="tw:flex tw:gap-4">
      <div aria-hidden="true" class="tw:h-32 tw:w-24 tw:shrink-0 tw:border tw:border-line tw:bg-surface"></div>
      <div class="tw:flex tw:min-w-0 tw:flex-col tw:gap-1.5">
        ${HeadingComponent.render({ size: 'medium', slots: { default: 'Quarterly letter, Q3' } })}
        ${TextComponent.render({ tone: 'danger', size: 'small', slots: { default: 'Failed: the site asked for a sign-in.' } })}
      </div>
    </div>
    ${DescriptionListComponent.render({
      slots: {
        items: [
          { truncate: true, slots: { term: 'Link', default: 'letters.example.org/2026/q3/quarterly-letter.pdf' } },
          { slots: { term: 'Folder', default: '/YoLeo' } },
          { slots: { term: 'Size', default: 'PDF · 1.1 MB' } }
        ]
      }
    })}
    <ol class="tw:m-0 tw:flex tw:flex-col tw:gap-2 tw:pl-5 tw:text-sm tw:text-ink-muted">
      ${Array.from({ length: logLines }, (_, index) => html`<li>10:${String(index).padStart(2, '0')} · Tried the link again; the site still asked for a sign-in.</li>`)}
    </ol>
    <div>${ButtonComponent.render({ size: 'small', slots: { default: 'Try again', leadingVisual: icon('retry') } })}</div>
  </div>`

/**
 * A Manager screen at 1280×800, scrolling sideways on a narrower canvas. The
 * top bar and the section header stand in for TopBar (#211) and SectionHeader
 * (#200); ManagerPage places them with the split.
 *
 * @param {object} options
 * @param {'light' | 'dark'} options.appearance
 * @param {string} options.section the section's title, in the header
 * @param {unknown} options.layout the ListDetailLayout
 */
const managerScreen = ({ appearance, section, layout }) => html`
  <div class="tw:max-w-full tw:overflow-x-auto">
    <div data-appearance=${appearance} class="tw:flex tw:h-[800px] tw:w-[1280px] tw:flex-col tw:border tw:border-edge tw:bg-page tw:font-ui tw:text-ink">
      <div class="tw:flex tw:h-14 tw:shrink-0 tw:items-center tw:border-b tw:border-line tw:bg-surface tw:px-6">
        <span class="tw:font-content tw:text-lg tw:font-semibold">YoLeo</span>
      </div>
      <div class="tw:mx-auto tw:flex tw:min-h-0 tw:w-[1120px] tw:flex-1 tw:flex-col">
        <div class="tw:flex tw:h-20 tw:shrink-0 tw:items-end tw:border-b-2 tw:border-edge tw:pb-3">
          <span class="tw:font-content tw:text-3xl tw:font-semibold">${section}</span>
        </div>
        ${layout}
      </div>
    </div>
  </div>`

/**
 * A place of the given height for the split alone, as wide as the Manager's
 * content, scrolling sideways on a narrower canvas.
 *
 * @param {unknown} layout the ListDetailLayout
 * @param {string} [height] a complete Tailwind height class
 */
const place = (layout, height = 'tw:h-[400px]') => html`
  <div class="tw:max-w-full tw:overflow-x-auto">
    <div class="tw:flex ${height} tw:w-[1120px] tw:flex-col tw:border tw:border-line tw:bg-page">${layout}</div>
  </div>`

const APPEARANCES = [['light', 'Light'], ['dark', 'Dark']]

export const Overview = {
  render: () => showcase(
    section({
      title: 'Downloads, an item open',
      description: 'As on Dm01: the 480px list column on the left with the open download marked, its details in the pane on the right.'
    }, APPEARANCES.map(([appearance, label]) => group(label, managerScreen({
      appearance,
      section: 'Downloads',
      layout: ListDetailLayoutComponent.render({
        slots: { list: downloads(`overview-${appearance}`, 'letter'), detail: downloadDetails(), placeholder: placeholder('downloads') }
      })
    })))),
    section({
      title: 'Configurations, nothing chosen',
      description: 'As on Cm01: with no configuration chosen, the pane shows the "Select a configuration" placeholder, centred in the pane.'
    }, APPEARANCES.map(([appearance, label]) => group(label, managerScreen({
      appearance,
      section: 'Configurations',
      layout: ListDetailLayoutComponent.render({ slots: { list: configurations(`overview-configurations-${appearance}`), placeholder: placeholder('configurations') } })
    }))))
  )
}

export const Playground = playground(ListDetailLayoutComponent, {
  args: { slots: { list: downloads('playground'), detail: null, placeholder: placeholder('downloads') } },
  frame: layout => place(layout, 'tw:h-[560px]')
})

export const NothingChosen = {
  name: 'Nothing chosen',
  render: () => showcase(section({
    title: 'Nothing chosen',
    description: 'Each section\'s placeholder while no item is open: a normal Blankslate, the same size in every section.'
  },
  group('Downloads', place(ListDetailLayoutComponent.render({ slots: { list: downloads('nothing-downloads'), placeholder: placeholder('downloads') } }))),
  group('Documents', place(ListDetailLayoutComponent.render({ slots: { list: documents('nothing-documents'), placeholder: placeholder('documents') } }))),
  group('Notices', place(ListDetailLayoutComponent.render({ slots: { list: notices('nothing-notices'), placeholder: placeholder('notices') } }))),
  group('Configurations', place(ListDetailLayoutComponent.render({ slots: { list: configurations('nothing-configurations'), placeholder: placeholder('configurations') } }))),
  group('New download', place(ListDetailLayoutComponent.render({ slots: { list: documents('nothing-new-download'), placeholder: placeholder('newDownload') } })))
  ))
}

/** The downloads ten times over, so the list column runs well past the screen. */
const LONG_DOWNLOADS = Array.from({ length: 10 }, (_, round) => DOWNLOADS.map(([key, ...rest]) => [`${key}-${round}`, ...rest])).flat()

export const LongList = {
  name: 'Long list',
  render: () => showcase(section({
    title: 'Long list',
    description: 'A long list in the column and a long log in the pane: each side scrolls on its own, and the header above stays put.'
  }, managerScreen({
    appearance: 'light',
    section: 'Downloads',
    layout: ListDetailLayoutComponent.render({
      slots: { list: list('Downloads', downloadRows('long', LONG_DOWNLOADS, 'letter-0')), detail: downloadDetails(40), placeholder: placeholder('downloads') }
    })
  })))
}
