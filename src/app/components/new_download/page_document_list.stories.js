import { html, render } from 'lit-html'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../../.storybook/showcase.js'
import { DocumentLink } from '../../../lib/link_scraper/document_link.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { PickerFolder } from '../../../lib/ui_framework/components/folder_picker_component.js'
import { DownloadChecksComponent } from './download_checks_component.js'
import { PageDocumentListComponent } from './page_document_list_component.js'

export default { title: 'NewDownload/PageDocumentList', parameters: { layout: 'fullscreen' } }

const ON_THIS_PAGE = 'On this page'
const LOOKING = 'Looking for documents on this page…'
const NONE_FOUND = 'No links to PDF or EPUB files on this page.'
const CANT_READ = 'Browsers don’t let extensions look at this kind of page (settings, new tab, the extension store). Paste a link instead.'
const OPENED_DIRECTLY = 'Open YoLeo from the toolbar on a web page, then open the Manager from there: the documents on that page appear here.'
const MOVED_ON = 'That tab no longer shows arxiv.org, so YoLeo can’t read it any more. Paste a link, or open YoLeo again on the page.'
const CAME_FROM = 'The tab you came from'

// The documents of the boards, as the link scraper finds them.
const LINKS = [
  new DocumentLink({ url: 'https://arxiv.org/pdf/1706.03762', format: 'pdf', text: 'Attention Is All You Need' }),
  new DocumentLink({ url: 'https://arxiv.org/src/1706.03762/supplementary.pdf', format: 'pdf', text: 'Supplementary material' }),
  new DocumentLink({ url: 'https://arxiv.org/talks/1706.03762/slides.pdf', format: 'pdf', text: 'Slides from the talk' })
]

// Fn22: names too long for two lines; the last link has no text, so its row shows its file name.
const LONG_LINKS = [
  new DocumentLink({
    url: 'https://arxiv.org/pdf/1512.03385',
    format: 'pdf',
    text: 'Deep Residual Learning for Image Recognition: A Comprehensive Survey of Architectures, Training Methods and Applications'
  }),
  new DocumentLink({
    url: 'https://arxiv.org/src/1512.03385/supplementary.pdf',
    format: 'pdf',
    text: 'Supplementary material: proofs, additional experiments and the full hyper-parameter tables'
  }),
  new DocumentLink({ url: 'https://openreview.net/attachment/Reviews_and_author_response.epub', format: 'epub', text: '' })
]

const OPENED = LINKS[0].url

/** The DownloadForm of the open row: the preview, Name and Folder, and the button. */
const FORM = {
  slots: {
    preview: { values: { title: 'Attention Is All You Need', facts: ['PDF', '2.2 MB', '15 pages'], site: 'arxiv.org', readingLabel: 'Reading the document…' } },
    name: { layout: 'horizontal', labelWidth: 'narrow', slots: { label: 'Name', textInput: { variant: 'inPlace', values: { value: 'Attention Is All You Need' } } } },
    folder: {
      layout: 'horizontal',
      labelWidth: 'narrow',
      slots: {
        label: 'Folder',
        folderPicker: {
          values: { path: '/YoLeo', selectedId: 'yoleo', treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
          props: {
            folders: [new PickerFolder({
              id: 'root',
              name: 'My files',
              path: '/',
              children: [new PickerFolder({ id: 'yoleo', name: 'YoLeo', path: '/YoLeo', children: [] })]
            })]
          },
          slots: { hint: 'Only folders are listed, never your documents.' }
        }
      }
    },
    submit: { values: { loadingAnnouncement: 'Starting the download' }, slots: { default: 'Download to reMarkable' } }
  }
}

const FILE_ICON = { values: { name: 'file' } }
// Fn25 and Mx25: the page can't be read
const NO_ACCESS_ICON = { values: { name: 'no-access' } }

// The list is a region named by its heading, and its open row's form a landmark named by the document's title: axe
// wants every landmark's name to be unique on the page. A view shows one list, so the names repeat only because these
// stories put several side by side.
const SEVERAL_LISTS = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } }

/**
 * The list at a surface's content width, on the page colour, never wider than a narrow canvas. Width classes are
 * passed written out in full, so Tailwind generates them.
 *
 * @param {string} width a `tw:w-[…]` class
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const box = (width, content) => html`<div class="${width} tw:max-w-[calc(100vw-6rem)] tw:border tw:border-line tw:bg-page">${content}</div>`

// The panels without their rail: the popup is 480px wide with a 56px rail; the side panel 400px; the Manager's list
// column 480px.
const popup = content => box('tw:w-[424px]', content)
const sidePanel = content => box('tw:w-[344px]', content)
const manager = content => box('tw:w-[480px]', content)

/**
 * @param {object} [options]
 * @param {DocumentLink[]} [options.links]
 * @param {string} [options.expandedUrl]
 * @param {string} [options.currentUrl]
 * @returns {object[]} the rows, as a view builds them
 */
const documents = ({ links = LINKS, expandedUrl, currentUrl } = {}) => PageDocumentListComponent.documentsFor(links, { expandedUrl, currentUrl })

const found = (options = {}) => PageDocumentListComponent.render({
  status: 'found',
  values: { title: ON_THIS_PAGE },
  slots: { documents: documents() },
  ...options
})

const overview = () => html`
  ${group('Popup', examples(
    example('Fn01 · found', popup(found())),
    example('Fn02 · a row open in place', popup(found({ slots: { documents: documents({ expandedUrl: OPENED }), form: FORM } })))))}
  ${group('Side panel', examples(
    example('Sx02 · a row chosen', sidePanel(found({ surface: 'sidePanel', slots: { documents: documents({ currentUrl: OPENED }) } })))))}`

export const Overview = {
  parameters: SEVERAL_LISTS,
  render: () => showcase(section({
    title: 'PageDocumentList',
    description: 'The documents YoLeo found on the current tab, in New download: the heading with how many, then one ' +
      'row per document. In the popup a row opens in place with the download form; in the side panel and the Manager ' +
      'the chosen row is marked and its form shows in the preview area.'
  }, appearances(overview)))
}

export const Playground = playground(PageDocumentListComponent, {
  args: {
    status: 'found',
    title: ON_THIS_PAGE,
    slots: { documents: documents(), note: LOOKING, noteIcon: FILE_ICON }
  },
  frame: popup
})

export const Statuses = {
  parameters: SEVERAL_LISTS,
  render: () => showcase(section({
    title: 'Statuses',
    description: 'While YoLeo looks, a Spinner and the note; then the rows and their number, or the note saying why ' +
      'there are none: 0 when the page has no documents, no number when it can’t be read. The note is a status ' +
      'region, so the wait and the answer are announced.'
  }, appearances(() => column(
    example('Fn23 · looking', popup(PageDocumentListComponent.render({ status: 'looking', values: { title: ON_THIS_PAGE }, slots: { note: LOOKING } }))),
    example('Fn01 · found', popup(found())),
    example('Fn24 · none found', popup(PageDocumentListComponent.render({
      status: 'none', values: { title: ON_THIS_PAGE }, slots: { noteIcon: FILE_ICON, note: NONE_FOUND }
    }))),
    example('Fn25 · the page can’t be read', popup(PageDocumentListComponent.render({
      status: 'unavailable', values: { title: ON_THIS_PAGE }, slots: { noteIcon: NO_ACCESS_ICON, note: CANT_READ }
    })))))))
}

/**
 * The popup's list with the view stood in for: pressing a row opens it in place, pressing it again closes it.
 *
 * @returns {HTMLDivElement}
 */
const tryIt = () => {
  const container = document.createElement('div')
  const state = { expandedUrl: OPENED }
  const draw = () => render(popup(found({
    slots: { documents: documents({ expandedUrl: state.expandedUrl }), form: state.expandedUrl === OPENED ? FORM : undefined }
  })), container)
  // Only the first document has a form in this story: the others open without one.
  container.addEventListener('yo-ui--list-item:open', ({ target }) => {
    state.expandedUrl = state.expandedUrl === target.dataset.url ? undefined : target.dataset.url
    draw()
  })
  draw()
  return container
}

// What the view puts in an open row when nothing can be sent: the checks alone, and "Try again" when it may help.
const PANEL = html`
  ${DownloadChecksComponent.render({
    values: { label: 'Things to check' },
    slots: {
      checks: [{
        tone: 'danger',
        slots: { title: 'Couldn’t read the document', default: 'The website answered “not found” (404). Check the link, or try again later.' }
      }]
    }
  })}
  ${ButtonComponent.render({ block: true, slots: { default: 'Try again', leadingVisual: { values: { name: 'retry' } } } })}`

export const Popup = {
  parameters: SEVERAL_LISTS,
  render: () => showcase(
    section({
      title: 'A row open in place',
      description: 'The open row is prominent with the ink bar, drops its description (the form’s preview says it) and ' +
        'holds the download form under the whole row. Its title button says it is expanded; focus stays on it, and ' +
        'the form comes next in the Tab order. Press a row to open or close it.'
    }, appearances(() => examples(example('Fn02 · the first row open', popup(found({
      slots: { documents: documents({ expandedUrl: OPENED }), form: FORM }
    })))))),
    section({
      title: 'A row open with its checks',
      description: 'A document that can’t be sent opens in place with what the view puts in the panel slot instead of a ' +
        'form: here the check that blocks it and "Try again" (Fn13).'
    }, appearances(() => examples(example('Fn13 · the first row open', popup(found({
      slots: { documents: documents({ expandedUrl: OPENED }), panel: PANEL }
    })))))),
    section({ title: 'Try it', description: 'Pressing a row opens it in place; pressing the open one closes it.' },
      examples(example('Fn01 → Fn02', tryIt()))),
    section({
      title: 'The heading collapsed, then opened',
      description: 'Once a document is open above the list, the heading becomes a button that shows or hides the ' +
        'rows, with a chevron at the end. Press it to try.'
    }, appearances(() => examples(
      example('Fn04 · collapsed', popup(found({ collapsible: true }))),
      example('Opened', popup(found({ collapsible: true, values: { title: ON_THIS_PAGE, expanded: true } })))))))
}

export const SidePanelAndManager = {
  name: 'Side panel and Manager',
  parameters: SEVERAL_LISTS,
  render: () => showcase(
    section({
      title: 'A current row',
      description: 'The chosen row is marked current, with the sunk fill and the ink bar and no chevron; its form shows ' +
        'in the preview area.'
    }, appearances(() => examples(
      example('Sx02 · side panel', sidePanel(found({ surface: 'sidePanel', slots: { documents: documents({ currentUrl: OPENED }) } })))))),
    section({
      title: 'In the Manager',
      description: 'The heading names the tab’s site, with a caption under it; when there is no tab to read, the note ' +
        'says why.'
    }, appearances(() => column(
      example('Mx01 · the tab you came from', manager(found({
        surface: 'manager', values: { title: 'On arxiv.org', caption: CAME_FROM }, slots: { documents: documents({ currentUrl: OPENED }) }
      }))),
      example('Mx24 · opened directly', manager(PageDocumentListComponent.render({
        surface: 'manager', status: 'unavailable', values: { title: 'On a page' }, slots: { noteIcon: FILE_ICON, note: OPENED_DIRECTLY }
      }))),
      example('Mx25 · the tab moved on', manager(PageDocumentListComponent.render({
        surface: 'manager', status: 'unavailable', values: { title: 'On arxiv.org', caption: CAME_FROM }, slots: { noteIcon: NO_ACCESS_ICON, note: MOVED_ON }
      })))))))
}

export const LongNames = {
  parameters: SEVERAL_LISTS,
  render: () => showcase(section({
    title: 'Long names',
    description: 'Titles are cut after two lines, and show in full in a tooltip on hover and on keyboard focus. A link ' +
      'with no text shows its file name.'
  }, appearances(() => examples(
    example('Fn22 · popup', popup(found({ slots: { documents: documents({ links: LONG_LINKS }) } }))),
    example('Side panel', sidePanel(found({ surface: 'sidePanel', slots: { documents: documents({ links: LONG_LINKS }) } })))))))
}
