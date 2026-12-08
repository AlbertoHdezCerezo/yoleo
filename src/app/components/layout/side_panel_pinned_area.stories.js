import { html, nothing } from 'lit-html'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../../../.storybook/showcase.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { DescriptionListComponent } from '../../../lib/ui_framework/components/description_list_component.js'
import { PickerFolder } from '../../../lib/ui_framework/components/folder_picker_component.js'
import { HeadingComponent } from '../../../lib/ui_framework/components/heading_component.js'
import { IconComponent } from '../../../lib/ui_framework/components/icon_component.js'
import { ListComponent } from '../../../lib/ui_framework/components/list_component.js'
import { ProgressBarComponent } from '../../../lib/ui_framework/components/progress_bar_component.js'
import { TextComponent } from '../../../lib/ui_framework/components/text_component.js'
import { TextInputComponent } from '../../../lib/ui_framework/components/text_input_component.js'
import { ConfigurationEditorComponent } from '../configurations/configuration_editor_component.js'
import { SidePanelPinnedAreaComponent } from './side_panel_pinned_area_component.js'

export default { title: 'Layout/SidePanelPinnedArea', parameters: { layout: 'fullscreen' } }

// The side panel's width, never wider than a narrow canvas, nor than a panel of appearances(), which sit side by side
// from md up. An example's width can't follow its parent's: examples shrink to their content.
const WIDTH = 'tw:w-[400px] tw:max-w-[calc(100vw-6rem)]'
const PANEL_WIDTH = `${WIDTH} tw:md:max-w-[calc(50vw-5rem)]`

/**
 * The side panel around the pinned area: its section header, the pinned block and the list that scrolls under it.
 * Plain markup stands in for SidePanelFrame and SectionHeader (#200); the list is the real List.
 *
 * @param {object} options
 * @param {string} options.section the section's name, its header's heading
 * @param {unknown} options.pinned what SidePanelPinnedArea.render() returns
 * @param {string[]} options.rows the list's titles; none leaves the list out
 * @param {string} [options.width]
 * @returns {import('lit-html').TemplateResult}
 */
const sidePanel = ({ section, pinned, rows, width = WIDTH }) => html`
  <div class="${width} tw:flex tw:flex-col tw:border tw:border-line tw:bg-page">
    <div class="tw:border-b tw:border-line tw:bg-surface tw:px-8 tw:py-5">
      ${HeadingComponent.render({ tag: 'h3', size: 'small', slots: { default: section } })}
    </div>
    ${pinned}
    ${rows.length
      ? ListComponent.render({ aria: { label: section }, slots: { items: rows.map(title => ({ slots: { default: title } })) } })
      : nothing}
  </div>`

/**
 * A document's cover. Plain markup stands in for DocumentThumbnail (#203).
 *
 * @param {string} size its width and height classes
 * @returns {import('lit-html').TemplateResult}
 */
const thumbnail = (size) => html`
  <span aria-hidden="true" class="${size} tw:shrink-0 tw:flex tw:flex-col tw:gap-1 tw:border tw:border-line tw:bg-surface tw:p-1.5">
    <span class="tw:h-1 tw:w-4/5 tw:bg-ink"></span>
    <span class="tw:h-0.5 tw:w-3/5 tw:bg-hint"></span>
    <span class="tw:mt-1 tw:h-0.5 tw:bg-line"></span>
    <span class="tw:h-0.5 tw:bg-line"></span>
    <span class="tw:h-0.5 tw:w-2/3 tw:bg-line"></span>
  </span>`

/**
 * One line under a document's title: a muted icon and words. Plain markup stands in for StateLabel (#204) and for
 * ListItemDescription outside a list row (#196).
 *
 * @param {string} icon
 * @param {unknown} words
 * @returns {import('lit-html').TemplateResult}
 */
const fact = (icon, words) => html`
  <div class="tw:flex tw:min-w-0 tw:items-center tw:gap-2.5 tw:text-ink-muted">
    ${IconComponent.render({ classes: 'tw:shrink-0', values: { name: icon } })}
    ${TextComponent.render({ font: 'ui', size: 'small', tone: 'muted', truncate: 'oneLine', slots: { default: words } })}
  </div>`

/**
 * A document's cover, title and lines, side by side.
 *
 * @param {object} options
 * @param {string} options.size the cover's size classes
 * @param {string} options.title
 * @param {unknown[]} options.lines what fact() returns, or any template
 * @returns {import('lit-html').TemplateResult}
 */
const documentSummary = ({ size, title, lines }) => html`
  <div class="tw:flex tw:gap-4">
    ${thumbnail(size)}
    <div class="tw:flex tw:min-w-0 tw:flex-1 tw:flex-col tw:gap-1.5">
      ${TextComponent.render({ size: 'large', weight: 'semibold', truncate: 'twoLines', slots: { default: title } })}
      ${lines}
    </div>
  </div>`

/**
 * @param {Array<[string, string, string?]>} buttons each button's words, icon and variant
 * @returns {import('lit-html').TemplateResult}
 */
const buttons = (buttons) => html`
  <div class="tw:flex tw:flex-wrap tw:gap-2">
    ${buttons.map(([label, icon, variant]) => ButtonComponent.render({
      size: 'small', variant, slots: { default: label, leadingVisual: { values: { name: icon } } }
    }))}
  </div>`

/**
 * @param {Array<[string, string]>} items each term and value
 * @returns {import('lit-html').TemplateResult}
 */
const details = (items) => DescriptionListComponent.render({
  size: 'small',
  slots: { items: items.map(([term, value]) => ({ slots: { term, default: value } })) }
})

const DOWNLOADS = ['Quarterly letter, Q3', 'Field notes on reading', 'Attention Is All You Need']
const DOCUMENTS = ['Annual report 2025', 'Field notes on reading', 'Quarterly letter, Q3']

// The Downloads view's ticket (not written yet) fills these. Ds01: the current download, no Close.
const currentDownload = () => SidePanelPinnedAreaComponent.render({
  slots: {
    eyebrow: 'Now',
    default: documentSummary({
      size: 'tw:w-14 tw:h-18.5',
      title: 'Annual report 2025',
      lines: [
        fact('link', 'example-corp.com/investors/annual-report-2025.pdf'),
        fact('upload', 'Sending · 3.1 of 4.8 MB'),
        html`<div class="tw:flex tw:items-center tw:gap-3 tw:pl-6.5">
          <div class="tw:flex-1">${ProgressBarComponent.render({ size: 'small', values: { value: 64, label: 'Sending' } })}</div>
          ${TextComponent.render({ font: 'ui', size: 'small', tabular: true, slots: { default: '64%' } })}
        </div>`
      ]
    })
  }
})

// Ds03: a chosen download, with Close.
const chosenDownload = () => SidePanelPinnedAreaComponent.render({
  slots: {
    eyebrow: 'Selected',
    close: { values: { label: 'Close the download’s details' } },
    default: html`<div class="tw:flex tw:flex-col tw:gap-6">
      ${documentSummary({
        size: 'tw:w-16 tw:h-21',
        title: 'Quarterly letter, Q3',
        lines: [fact('x', 'Failed · The website refused access (403).'), fact('link', 'letters.example.org/2026/q3/quarterly-letter.pdf')]
      })}
      ${buttons([['Try again', 'retry', 'primary'], ['Open the link', 'external'], ['Remove', 'trash', 'invisible']])}
      ${details([['Name', 'Quarterly letter, Q3'], ['Folder', '/YoLeo'], ['Format', 'PDF'], ['Started', 'Today, 10:46']])}
    </div>`
  }
})

// The Documents view's ticket (not written yet). Os01: a chosen document, with Close.
const chosenDocument = () => SidePanelPinnedAreaComponent.render({
  slots: {
    eyebrow: 'Selected',
    close: { values: { label: 'Close the document’s details' } },
    default: html`<div class="tw:flex tw:flex-col tw:gap-6">
      ${documentSummary({ size: 'tw:w-18 tw:h-24', title: 'Attention Is All You Need', lines: [fact('check', 'On your reMarkable')] })}
      ${buttons([['Rename', 'pencil'], ['Move', 'folder-move'], ['Source', 'external'], ['Trash', 'trash', 'invisible']])}
      ${details([['Folder', '/YoLeo'], ['File', 'PDF · 2.2 MB · 15 pages'], ['Sent', 'Today'], ['Source', 'arxiv.org/pdf/1706.03762']])}
    </div>`
  }
})

// Cs02: the configuration editor, with Close. The board has no eyebrow, its row holds the configuration's name; here
// the eyebrow says what the block is and the name heads the editor, which it names.
const configurationEditor = () => SidePanelPinnedAreaComponent.render({
  slots: {
    eyebrow: 'Editing',
    close: { values: { label: 'Close the editor' } },
    default: html`<div class="tw:flex tw:flex-col tw:gap-5">
      ${HeadingComponent.render({
        id: 'configuration-default-title', tag: 'h4', size: 'small', slots: { default: 'Default', leadingVisual: { values: { name: 'star' } } }
      })}
      ${ConfigurationEditorComponent.render({
        values: { sizeLimitLabel: 'Size limit', noLimitText: 'No limit', unitText: 'MB', formatsLabel: 'Formats' },
        aria: { labelledby: 'configuration-default-title' },
        slots: {
          folder: {
            slots: {
              label: 'Folder',
              folderPicker: {
                values: { path: '/YoLeo', selectedId: 'yoleo', treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
                props: { folders: [new PickerFolder({ id: 'yoleo', name: 'YoLeo', path: '/YoLeo', children: [] })] },
                slots: { hint: 'Only folders are listed, never your documents.' }
              }
            }
          },
          sizeLimit: { values: { checked: false } },
          formats: {
            slots: {
              checkboxes: [
                { values: { value: 'pdf', checked: true }, slots: { default: 'PDF' } },
                { values: { value: 'epub', checked: true }, slots: { default: 'EPUB' } }
              ]
            }
          },
          submit: { slots: { default: 'Save' } },
          cancel: { slots: { default: 'Cancel' } }
        }
      })}
    </div>`
  }
})

// The New download view's ticket (not written yet). Sx02: the document on the page, no Close.
const newDownloadPreview = () => SidePanelPinnedAreaComponent.render({
  slots: {
    eyebrow: 'On this page',
    default: html`<div class="tw:flex tw:flex-col tw:gap-6">
      ${documentSummary({ size: 'tw:w-18 tw:h-24', title: 'Attention Is All You Need', lines: [fact('file', 'PDF · 2.2 MB · 15 pages'), fact('globe', 'arxiv.org')] })}
      ${TextInputComponent.render({ size: 'small', values: { label: 'Name', value: 'Attention Is All You Need' } })}
      ${ButtonComponent.render({ variant: 'primary', block: true, slots: { default: 'Download to reMarkable', leadingVisual: { values: { name: 'download' } } } })}
    </div>`
  }
})

// A pinned area is a region named by its eyebrow, and axe wants every region's name to be unique on the page. A side
// panel pins one block at a time, so the names repeat only because these stories put several side panels side by side.
const SEVERAL_SIDE_PANELS = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } }

export const Overview = {
  parameters: SEVERAL_SIDE_PANELS,
  render: () => showcase(section({
    title: 'SidePanelPinnedArea',
    description: 'The raised block under the side panel’s section header: what the view pins there, under an eyebrow that ' +
      'names it and, when the view allows it, a Close button. The list below it scrolls; the pinned block stays.'
  }, appearances(() => column(
    example('“Now” · the current download, no Close (Ds01)', sidePanel({
      section: 'Downloads', pinned: currentDownload(), rows: DOWNLOADS, width: PANEL_WIDTH
    })),
    example('“Selected” · a chosen download, with Close (Ds03)', sidePanel({
      section: 'Downloads', pinned: chosenDownload(), rows: DOWNLOADS, width: PANEL_WIDTH
    }))))))
}

export const Playground = playground(SidePanelPinnedAreaComponent, {
  args: {
    slots: {
      eyebrow: 'Selected',
      close: { values: { label: 'Close the details' } },
      default: 'What the view pins: the current download, the chosen item’s details, an editor or a preview.'
    }
  },
  frame: (section) => html`<div class=${WIDTH}>${section}</div>`
})

export const Sections = {
  parameters: SEVERAL_SIDE_PANELS,
  render: () => showcase(section({
    title: 'Sections',
    description: 'The pinned blocks of the boards, rebuilt with one spacing: the eyebrow’s row, as high as Close, then ' +
      '16px, then the content. Plain markup and base components stand in for each view’s content, or the real component where it exists.'
  }, column(
    example('Downloads · “Now” (Ds01)', sidePanel({ section: 'Downloads', pinned: currentDownload(), rows: DOWNLOADS })),
    example('Downloads · “Selected” with Close (Ds03)', sidePanel({ section: 'Downloads', pinned: chosenDownload(), rows: DOWNLOADS })),
    example('Documents · “Selected” with Close (Os01)', sidePanel({ section: 'Documents', pinned: chosenDocument(), rows: DOCUMENTS })),
    example('Configurations · the editor with Close (Cs02)', sidePanel({
      section: 'Configurations', pinned: configurationEditor(), rows: ['Default', 'Papers', 'Books']
    })),
    example('New download · “On this page” (Sx02)', sidePanel({ section: 'New download', pinned: newDownloadPreview(), rows: [] }))
  )))
}
