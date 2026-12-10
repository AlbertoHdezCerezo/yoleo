import { contextOf } from '../../context/provided_context.js'
import { NoAccount } from '../../events/account/no_account.js'
import { DownloadPreviewed } from '../../events/downloads/download_previewed.js'
import { DownloadStarted } from '../../events/downloads/download_started.js'
import { PreviewDownload } from '../../events/downloads/preview_download.js'
import { PreviewManager } from '../../managers/downloads/preview_manager.js'
import { StartManager } from '../../managers/downloads/start_manager.js'
import { ListManager } from '../../managers/folders/list_manager.js'
import { ScanManager } from '../../managers/pages/scan_manager.js'
import { NoPageError } from '../../managers/pages/errors.js'
import { Attempt } from '../../models/attempt.js'
import { Download } from '../../models/download.js'
import { NoAccountError } from '../../models/errors.js'
import { PageUnreadableError } from '../../../lib/browser/index.js'
import { EventRejected } from '../../../lib/events/index.js'
import { DocumentLink } from '../../../lib/link_scraper/document_link.js'
import { BaseApi } from '../../../lib/remarkable_cloud/base_api/base_api.js'
import { BaseComponent, html, nothing, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { BlankslateComponent } from '../../../lib/ui_framework/components/blankslate_component.js'
import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'
import { EyebrowComponent } from '../../../lib/ui_framework/components/eyebrow_component.js'
import { PickerFolder } from '../../../lib/ui_framework/components/folder_picker_component.js'
import { InlineMessageComponent } from '../../../lib/ui_framework/components/inline_message_component.js'
import { TextInputComponent } from '../../../lib/ui_framework/components/text_input_component.js'
import { SectionComponent } from '../layout/section_component.js'
import { DocumentPreviewComponent } from './document_preview_component.js'
import { DownloadChecksComponent } from './download_checks_component.js'
import { DownloadFormComponent } from './download_form_component.js'
import { PageDocumentListComponent } from './page_document_list_component.js'
import { PreviewWords } from './preview_words.js'

/** @typedef {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} RenderArguments */
/** @typedef {import('../../downloads/preview.js').PreviewRecord} PreviewRecord */

const CLOUD_STATES = ['connected', 'checking', 'notConnected', 'noAccess']

/**
 * @param {RenderArguments} view
 * @returns {typeof BaseNewDownloadSection} the surface's section that renders: it says what differs on its surface
 */
const sectionOf = view => view.definition.owner

// What the page's scan found: still looking, documents, none, or why it couldn't look.
const LOOKING = 'looking'
const FOUND = 'found'
const NONE = 'none'
const UNAVAILABLE = 'unavailable'
// Why the page couldn't be read.
const UNREADABLE = 'unreadable'
const NO_PAGE = 'noPage'
const FAILED = 'failed'

// Where the open document came from.
const FROM_PAGE = 'page'
const FROM_FIELD = 'field'

// The open document's phase: read, ready to send, blocked by a check, failed to read, waiting for set-up, sending, sent.
const READING = 'reading'
const READY = 'ready'
const BLOCKED = 'blocked'
const NO_ACCOUNT = 'noAccount'
const STARTING = 'starting'
const STARTED = 'started'
/** The phases DownloadForm draws; the others show the checks alone, or why nothing can be sent. */
const FORM_PHASES = [READING, READY, STARTING, STARTED]

// Whether the folders could be listed.
const UNLISTED = ''
const LISTING = 'listing'
const LISTED = 'listed'

/** The folder picker's top level: the library itself, whose folders `Folders.List` gives for a null parent. */
const MY_FILES = Object.freeze({ id: 'my-files', name: 'My files', path: '/' })
/** How the top level is kept in `folderLevels`, which keys each level by its parent's id. */
const TOP_LEVEL = ''

/** The changes to the link field that open its web address at once: a paste or a drop, never typing (DL-2). */
const OPENED_AT_ONCE = ['insertFromPaste', 'insertFromDrop']

/** The checks after which the same link may be read again. */
const READ_AGAIN_KINDS = ['unreadable', 'offline']

const PAGE_NOTES = Object.freeze({
  [LOOKING]: 'Looking for documents on this page…',
  [NONE]: 'No links to PDF or EPUB files on this page.',
  [UNREADABLE]: 'Browsers don’t let extensions look at this kind of page (settings, new tab, the extension store). Paste a link instead.',
  [NO_PAGE]: 'Open YoLeo from the toolbar on a web page, then open the Manager from there: the documents on that page appear here.',
  [FAILED]: 'YoLeo couldn’t look at this page. Paste a link instead.'
})

/** The form's note while the cloud can't be reached: the download would fail (Fn07; Fn08 is dropped). */
const CLOUD_NOTES = Object.freeze({
  notConnected: 'Not connected to the reMarkable cloud. The download will fail until it’s back; you can try it again from Downloads.',
  noAccess: 'YoLeo has lost access to your reMarkable account. The download will fail until you connect it again; you can try it again from Downloads.'
})

/** The words of the eyebrow over the open document: where it came from. */
const SOURCE_WORDS = Object.freeze({ [FROM_PAGE]: 'On this page', [FROM_FIELD]: 'Paste a link' })

/** A part of the content, under the section's header: a column, scrolled by the section. */
const SECTION = 'tw:relative tw:flex tw:flex-col tw:gap-3 tw:px-8 tw:pt-6 tw:pb-6 tw:border-b tw:border-line'
/** A pasted document open in the popup raises its section, with the ink bar on its start edge (Fn04). */
const RAISED = 'tw:data-[open=true]:bg-surface tw:data-[open=true]:before:absolute tw:data-[open=true]:before:inset-y-0 ' +
  'tw:data-[open=true]:before:left-0 tw:data-[open=true]:before:border-l-4 tw:data-[open=true]:before:border-ink'
/** The open document, under the field, the side panel's pinned area or the Manager's pane. */
const DOCUMENT = 'tw:flex tw:min-w-0 tw:flex-col tw:gap-5'

/**
 * The New download section, where most downloads start (UC5, UC7, UC8, DL-1,
 * DL-2), in the popup, the side panel and the Manager. It shows the link
 * field ("Paste a link"), the documents YoLeo found on the reader's page
 * ("On this page") and the open document: its preview, then the form that
 * sends it, or its checks alone when nothing can be sent, or why.
 *
 * When it connects it reads the reader's page with `Pages.Scan`. Opening a
 * document (a row, or a web address pasted in the field) previews it with
 * `Downloads.Preview`; a ready form lists the folders with `Folders.List`;
 * sending it triggers `Downloads.Start`. Only one document is open at a
 * time, and a reply that comes after another document was opened, or after
 * the section went away, is ignored. Links are the reader's: never logged nor
 * kept (SE-5, SE-8).
 *
 * Each surface has its own New download section, which extends this one
 * with its surface (`surface`), its `switchSection` action and what it does
 * differently, through the hooks below: the popup opens a document in place
 * (`opensInPlace`), the side panel pins it above the list (`pinnedFor`), and
 * the Manager shows it beside the list (`contentFor`), larger and with the
 * file and author. They are `Surfaces.Popup.Sections.NewDownloadSection`,
 * `Surfaces.SidePanel.…` and `Surfaces.Manager.…`. This one is not a
 * component of its own: the registry only takes `*_component.js` files.
 *
 * Each draws a `Layout.Section` inside the frame its surface's layout
 * owns, which gives it the cloud's state and switches sections on
 * `switchSection` (docs/design/pages.md, "The sections' contract"). The
 * cloud's state shows as the form's note, not a banner (decision 7). New
 * download has no item to open, so `item` is not read.
 *
 * @example
 * Surfaces.Popup.Sections.NewDownloadSection.render({
 *   values: { cloudState: 'connected', item: '' },
 *   actions: { switchSection: this.boundMethodToChildComponent('switchSection') } // event.detail: { section, item }
 * })
 */
export class BaseNewDownloadSection extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:flex-1 tw:flex tw:flex-col tw:min-h-0')
    // from the layout
    this.value('cloudState', StimulusValueTypes.String, { default: 'connected', in: CLOUD_STATES })
    // the layout's; New download has no item to open, so it is not read
    this.value('item', StimulusValueTypes.String, { default: '' })

    // the section's own state: the page's scan
    this.value('pageStatus', StimulusValueTypes.String, { default: LOOKING, in: [LOOKING, FOUND, NONE, UNAVAILABLE] })
    this.value('pageReason', StimulusValueTypes.String, { default: '', in: ['', UNREADABLE, NO_PAGE, FAILED] })
    // DocumentLink#toObject()s, in page order
    this.value('pageLinks', StimulusValueTypes.Array, { default: [] })
    // the link field
    this.value('link', StimulusValueTypes.String, { default: '' })
    this.value('linkInvalid', StimulusValueTypes.Boolean, { default: false })
    // the open document
    this.value('openUrl', StimulusValueTypes.String, { default: '' })
    this.value('openFrom', StimulusValueTypes.String, { default: '', in: ['', FROM_PAGE, FROM_FIELD] })
    this.value('phase', StimulusValueTypes.String, { default: READING, in: [READING, READY, BLOCKED, FAILED, NO_ACCOUNT, STARTING, STARTED] })
    // DownloadPreviewed's preview: a PreviewRecord
    this.value('preview', StimulusValueTypes.Object, { default: {} })
    this.value('name', StimulusValueTypes.String, { default: '' })
    this.value('folderPath', StimulusValueTypes.String, { default: '' })
    this.value('folderForSite', StimulusValueTypes.Boolean, { default: false })
    this.value('folderAsDefault', StimulusValueTypes.Boolean, { default: false })
    this.value('startFailed', StimulusValueTypes.Boolean, { default: false })
    // the folders listed so far, by their parent's id (TOP_LEVEL for the top level), and whether they could be
    this.value('folderLevels', StimulusValueTypes.Object, { default: {} })
    this.value('foldersStatus', StimulusValueTypes.String, { default: UNLISTED, in: [UNLISTED, LISTING, LISTED, UNAVAILABLE] })
    // DownloadStarted's download and attempt, their models' toObject()s
    this.value('download', StimulusValueTypes.Object, { default: {} })
    this.value('attempt', StimulusValueTypes.Object, { default: {} })
  }

  /** @returns {'popup' | 'sidePanel' | 'manager'} the surface it draws, as Section names it */
  static get surface () {
    throw new Error(`${this.name} must say which surface it draws`)
  }

  // --- What a surface's section may change ------------------------------

  /** @returns {boolean} whether an open document shows where it was opened: in its row, or under the field */
  static get opensInPlace () {
    return false
  }

  /** @returns {'medium' | 'large'} DocumentPreview's size */
  static get previewSize () {
    return 'medium'
  }

  /** @returns {boolean} whether the preview names the file and its author (Mx04) */
  static get showsFileAndAuthor () {
    return false
  }

  /**
   * @param {RenderArguments} view
   * @returns {object|null} SidePanelPinnedArea options, for the side panel's pinned block; none elsewhere
   */
  static pinnedFor (view) {
    return null
  }

  /**
   * @param {RenderArguments} view
   * @param {import('lit-html').TemplateResult} list the link field and the page's documents
   * @returns {import('lit-html').TemplateResult} the section's content: the list, unless the surface lays it out
   */
  static contentFor (view, list) {
    return list
  }

  /**
   * @param {RenderArguments} view
   * @returns {{ title: string, caption: string }} the page list's heading, and the caption under it
   */
  static pageListWordsFor (view) {
    return { title: 'On this page', caption: '' }
  }

  /** @type {import('../../context/provided_context.js').ApplicationContext} the page's, found on connect */
  #applicationContext
  /** @type {boolean} whether it is connected: a reply after it went away is ignored */
  #connected = false
  /** @type {number} counts the documents opened, so a reply for one opened before the current is ignored */
  #opened = 0
  /** @type {string|null} the URL of the row to give focus back to once the section renders */
  #focusRowAfterRender = null

  /** Finds the context and reads the reader's page. */
  connect () {
    this.#applicationContext = contextOf(this.element)
    this.#connected = true
    this.#run('reading the page', () => this.#scan())
  }

  /** Nothing to stop: no broadcast is followed. A reply that comes from now on is ignored. */
  disconnect () {
    this.#connected = false
  }

  // --- The template -----------------------------------------------------

  /**
   * The section on its surface, filled with New download's parts.
   *
   * @this {RenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const Section = sectionOf(this)
    const list = html`${BaseNewDownloadSection.pasteSectionFor(this)}${BaseNewDownloadSection.pageListFor(this)}`
    return SectionComponent.render({
      surface: Section.surface,
      slots: {
        header: { slots: { title: 'New download' } },
        pinned: Section.pinnedFor(this),
        default: Section.contentFor(this, list)
      }
    })
  }

  /**
   * "Paste a link": the field, Fn10's message under it and, in the popup,
   * the pasted document, the section raised while it is open (Fn04).
   *
   * @param {RenderArguments} view
   * @returns {import('lit-html').TemplateResult}
   */
  static pasteSectionFor (view) {
    const inPlace = sectionOf(view).opensInPlace && view.openFrom === FROM_FIELD
    const messageId = `${view.id}-link-message`
    const section = view.htmlTag('section', {
      classes: `${SECTION} ${RAISED}`,
      data: { open: inPlace },
      aria: { labelledby: `${view.id}-paste-heading` }
    })
    const field = TextInputComponent.render({
      size: 'large',
      invalid: view.linkInvalid,
      values: {
        type: 'url',
        label: 'Link to a document',
        placeholder: 'https://',
        value: view.link,
        inputId: `${view.id}-link`,
        describedby: view.linkInvalid ? messageId : ''
      },
      slots: { leadingVisual: { values: { name: 'link' } } },
      actions: { input: view.boundMethodToChildComponent('linkChanged'), change: view.boundMethodToChildComponent('linkLeft') }
    })
    const message = view.linkInvalid
      ? InlineMessageComponent.render({ id: messageId, variant: 'danger', slots: { default: 'This isn’t a web address. Copy the full link, starting with https://' } })
      : nothing
    return section.render(html`
      ${view.htmlTag('h2', { id: `${view.id}-paste-heading`, classes: 'tw:m-0' }).render(EyebrowComponent.render({ slots: { default: 'Paste a link' } }))}
      ${field}${message}
      ${inPlace ? view.htmlTag('div', { classes: `${DOCUMENT} tw:pt-4` }).render(BaseNewDownloadSection.documentFor(view)) : nothing}`)
  }

  /**
   * "On this page": the rows of the page's documents, or why there are
   * none. In the popup a row opens in place with its form; while a pasted
   * document is open above, the list folds away (Fn04).
   *
   * @param {RenderArguments} view
   * @returns {import('lit-html').TemplateResult}
   */
  static pageListFor (view) {
    const Section = sectionOf(view)
    const inPlace = Section.opensInPlace
    const fromPage = view.openFrom === FROM_PAGE
    const found = view.pageStatus === FOUND
    const inRow = inPlace && fromPage && found
    const formInRow = inRow && FORM_PHASES.includes(view.phase)
    return PageDocumentListComponent.render({
      id: `${view.id}-page`,
      surface: Section.surface,
      status: view.pageStatus,
      collapsible: inPlace && view.openFrom === FROM_FIELD && found,
      values: Section.pageListWordsFor(view),
      slots: {
        documents: PageDocumentListComponent.documentsFor(view.pageLinks.map(link => DocumentLink.fromObject(link)), {
          expandedUrl: inRow ? view.openUrl : undefined,
          currentUrl: !inPlace && fromPage ? view.openUrl : undefined,
          open: view.boundMethodToChildComponent('openDocument')
        }),
        form: formInRow ? BaseNewDownloadSection.formFor(view) : null,
        panel: inRow && !formInRow ? BaseNewDownloadSection.panelFor(view) : null,
        note: found ? null : PAGE_NOTES[view.pageStatus === UNAVAILABLE ? view.pageReason : view.pageStatus],
        noteIcon: view.pageStatus === UNAVAILABLE ? { values: { name: 'no-access' } } : { values: { name: 'info' } }
      }
    })
  }

  /**
   * The open document apart from the list, as the side panel and the
   * Manager show it: the form, or the panel, in a column.
   *
   * @param {RenderArguments} view
   * @returns {import('lit-html').TemplateResult}
   */
  static openDocumentFor (view) {
    return view.htmlTag('div', { classes: DOCUMENT }).render(BaseNewDownloadSection.documentFor(view))
  }

  /**
   * @param {RenderArguments} view
   * @returns {string} where the open document came from, in words, for the eyebrow over it
   */
  static sourceOf (view) {
    return SOURCE_WORDS[view.openFrom]
  }

  /**
   * The open document, wherever it shows: the form, or the panel.
   *
   * @param {RenderArguments} view
   * @returns {import('lit-html').TemplateResult}
   */
  static documentFor (view) {
    return FORM_PHASES.includes(view.phase) ? DownloadFormComponent.render(BaseNewDownloadSection.formFor(view)) : BaseNewDownloadSection.panelFor(view)
  }

  /**
   * DownloadForm's options, from reading to started.
   *
   * @param {RenderArguments} view
   * @returns {object}
   */
  static formFor (view) {
    const readable = view.phase !== READING
    const words = readable ? BaseNewDownloadSection.wordsFor(view) : null
    return {
      id: `${view.id}-form`,
      surface: sectionOf(view).surface,
      phase: view.phase,
      slots: {
        preview: readable ? BaseNewDownloadSection.previewFor(view, words) : { reading: true, values: { readingLabel: 'Reading the document…' } },
        name: readable ? BaseNewDownloadSection.nameFieldFor(view) : null,
        folder: readable ? BaseNewDownloadSection.folderFieldFor(view) : null,
        flags: readable && BaseNewDownloadSection.folderIsUnusual(view) ? BaseNewDownloadSection.flagsFor(view) : null,
        checks: words?.checks.length ? { values: { label: 'Things to check' }, slots: { checks: words.checks } } : null,
        note: BaseNewDownloadSection.noteFor(view),
        submit: words ? { values: { loadingAnnouncement: 'Starting the download' }, slots: { default: words.submitLabel } } : null,
        outcome: view.phase === STARTED ? BaseNewDownloadSection.outcomeFor(view) : null
      },
      actions: { send: view.boundMethodToChildComponent('startDownload') }
    }
  }

  /**
   * What shows instead of the form when nothing can be sent: the checks
   * alone, with the preview above for a format YoLeo can't send and "Try
   * again" when the link may read another time (Fn11–Fn14); the failure to
   * read it; or, with no account, setting YoLeo up first.
   *
   * @param {RenderArguments} view
   * @returns {import('lit-html').TemplateResult}
   */
  static panelFor (view) {
    if (view.phase === NO_ACCOUNT) {
      return BlankslateComponent.render({
        size: 'narrow',
        // in place, the panel is in a row, under the list's h2
        values: { headingTag: sectionOf(view).opensInPlace ? 'h3' : 'h2' },
        slots: {
          visual: { values: { name: 'tablet' } },
          heading: 'Set up YoLeo first',
          description: 'Connect YoLeo to your reMarkable account. It takes a minute, once.',
          primaryAction: { slots: { default: 'Set up YoLeo' }, actions: { press: view.boundMethodToChildComponent('openSetUp') } }
        }
      })
    }

    const tryAgain = ButtonComponent.render({
      block: true,
      slots: { default: 'Try again', leadingVisual: { values: { name: 'retry' } } },
      actions: { press: view.boundMethodToChildComponent('readAgain') }
    })
    if (view.phase === FAILED) {
      return html`${DownloadChecksComponent.render({
        values: { label: 'Things to check' },
        slots: { checks: [{ tone: 'danger', slots: { title: 'Couldn’t read the document', default: 'Something went wrong in YoLeo. Try again in a moment.' } }] }
      })}${tryAgain}`
    }

    const words = BaseNewDownloadSection.wordsFor(view)
    const kinds = view.preview.checks.map(({ kind }) => kind)
    return html`
      ${kinds.includes('unsupportedFormat') ? DocumentPreviewComponent.render({ size: sectionOf(view).previewSize, ...BaseNewDownloadSection.previewFor(view, words) }) : nothing}
      ${DownloadChecksComponent.render({ values: { label: 'Things to check' }, slots: { checks: words.checks } })}
      ${kinds.some(kind => READ_AGAIN_KINDS.includes(kind)) ? tryAgain : nothing}`
  }

  /**
   * @param {RenderArguments} view
   * @returns {PreviewWords} the preview's facts and checks, in words
   */
  static wordsFor (view) {
    return new PreviewWords(view.preview, { openConfigurations: view.boundMethodToChildComponent('openConfigurations') })
  }

  /**
   * DocumentPreview's options: the title the file gives, else its name; on a
   * surface that shows them, the file's name and author when they are known
   * (Mx04).
   *
   * @param {RenderArguments} view
   * @param {PreviewWords} words
   * @returns {object}
   */
  static previewFor (view, words) {
    const { title, name, site, format, fileName, author } = view.preview
    const items = [['File', fileName], ['Author', author]]
      .filter(([, value]) => value)
      .map(([term, value]) => ({ slots: { term, default: value } }))
    return {
      values: { title: title || name, facts: words.facts, site, format: format ?? '' },
      slots: { details: sectionOf(view).showsFileAndAuthor && items.length > 0 ? { slots: { items } } : null }
    }
  }

  /**
   * Name, editable in place; Fn19's message once sent empty.
   *
   * @param {RenderArguments} view
   * @returns {object} FormControl options
   */
  static nameFieldFor (view) {
    const empty = view.name.trim() === ''
    return {
      layout: 'horizontal',
      labelWidth: 'narrow',
      invalid: empty,
      slots: {
        label: 'Name',
        textInput: { variant: 'inPlace', values: { value: view.name }, actions: { input: view.boundMethodToChildComponent('nameChanged') } },
        validation: empty ? { variant: 'danger', slots: { default: 'Give the document a name.' } } : null
      }
    }
  }

  /**
   * Folder, the picker's button, with the folders listed so far (Fn20).
   *
   * @param {RenderArguments} view
   * @returns {object} FormControl options
   */
  static folderFieldFor (view) {
    return {
      layout: 'horizontal',
      labelWidth: 'narrow',
      slots: {
        label: 'Folder',
        folderPicker: {
          loading: view.foldersStatus !== LISTED && view.foldersStatus !== UNAVAILABLE,
          unavailable: view.foldersStatus === UNAVAILABLE,
          values: {
            path: view.folderPath,
            selectedId: BaseNewDownloadSection.selectedFolderIdOf(view),
            treeLabel: 'Folders on your reMarkable',
            loadingText: 'Loading folders'
          },
          props: { folders: [BaseNewDownloadSection.folderOf(view, { ...MY_FILES, hasChildren: true }, null)] },
          slots: { hint: 'Only folders are listed, never your documents.', unavailableMessage: 'Folders can’t be listed right now.' },
          actions: {
            choose: view.boundMethodToChildComponent('folderChosen'),
            expand: view.boundMethodToChildComponent('listFolder')
          }
        }
      }
    }
  }

  /**
   * A listed folder as the picker shows it, with its children once listed.
   *
   * @param {RenderArguments} view
   * @param {{ id: string, name: string, path: string, hasChildren: boolean }} folder
   * @param {string|null} parentId the id `Folders.List` lists its children with
   * @returns {PickerFolder}
   */
  static folderOf (view, { id, name, path, hasChildren }, parentId) {
    const children = view.folderLevels[parentId ?? TOP_LEVEL]
    return new PickerFolder({
      id,
      name,
      path,
      hasChildren,
      children: children?.map(child => BaseNewDownloadSection.folderOf(view, child, child.id)) ?? null
    })
  }

  /**
   * @param {RenderArguments} view
   * @returns {string} the id of the listed folder at the chosen path; empty until it is listed
   */
  static selectedFolderIdOf (view) {
    if (view.folderPath === MY_FILES.path) return MY_FILES.id
    return Object.values(view.folderLevels).flat().find(({ path }) => path === view.folderPath)?.id ?? ''
  }

  /**
   * @param {RenderArguments} view
   * @returns {boolean} whether the chosen folder is not the one the configuration proposes (Fn26)
   */
  static folderIsUnusual (view) {
    return view.folderPath !== view.preview.folderPath
  }

  /**
   * The two folder flags (UC7), saved into the configurations (DL-9).
   *
   * @param {RenderArguments} view
   * @returns {object} CheckboxGroup options
   */
  static flagsFor (view) {
    return {
      slots: {
        checkboxes: [
          { values: { value: 'folderForSite', checked: view.folderForSite }, slots: { default: `Always use this folder for ${view.preview.site}` } },
          { values: { value: 'folderAsDefault', checked: view.folderAsDefault }, slots: { default: 'Make it the default folder' } }
        ],
        caption: 'Shown when you pick a folder other than the configured one. Saved in Configurations.'
      },
      actions: { change: view.boundMethodToChildComponent('flagChanged') }
    }
  }

  /**
   * The note over the button: why the download didn't start, or that the
   * cloud can't be reached (decision 7: in the form, not a banner).
   *
   * @param {RenderArguments} view
   * @returns {object|null} InlineMessage options
   */
  static noteFor (view) {
    if (view.startFailed) return { variant: 'danger', values: { announce: true }, slots: { default: 'The download didn’t start. Try again.' } }
    const note = CLOUD_NOTES[view.cloudState]
    return note ? { variant: 'attention', slots: { default: note } } : null
  }

  /**
   * DownloadOutcome's options, from the started download and its attempt (Fn06).
   *
   * @param {RenderArguments} view
   * @returns {object}
   */
  static outcomeFor (view) {
    const download = Download.fromObject(view.download)
    const attempt = Attempt.fromObject(view.attempt)
    return {
      slots: {
        title: 'Download started',
        details: {
          slots: {
            items: [
              { slots: { term: 'Name', default: download.name } },
              { slots: { term: 'Folder', default: attempt.folderPath } }
            ]
          }
        },
        default: 'You can close this window: YoLeo carries on and tells you when it’s on your reMarkable.',
        follow: { slots: { default: 'Follow it in YoLeo' }, actions: { press: view.boundMethodToChildComponent('followDownload') } }
      }
    }
  }

  // --- The page -----------------------------------------------------------

  /** The rows of the page's documents, or why there are none. */
  async #scan () {
    this.pageStatusValue = LOOKING
    try {
      const links = await ScanManager.call()
      if (!this.#connected) return
      this.pageLinksValue = links.map(link => link.toObject())
      this.pageStatusValue = links.length > 0 ? FOUND : NONE
    } catch (error) {
      if (!this.#connected) return
      this.pageReasonValue = BaseNewDownloadSection.#reasonOf(error)
      this.pageStatusValue = UNAVAILABLE
      // the reader is told; anything but a page YoLeo can't read is a bug, reported too
      if (this.pageReasonValue === FAILED) throw error
    }
  }

  /**
   * @param {Error} error what `Pages.Scan` threw
   * @returns {string} why the page couldn't be read
   */
  static #reasonOf (error) {
    if (error instanceof NoPageError) return NO_PAGE
    if (error instanceof PageUnreadableError) return UNREADABLE
    return FAILED
  }

  // --- The link field ---------------------------------------------------

  /**
   * The field changed. A web address pasted or dropped in opens as the
   * pasted document at once (DL-2); typed text waits until the reader
   * leaves the field having changed it, so the prefixes of a link being
   * typed are never read.
   *
   * @param {InputEvent} event
   */
  linkChanged (event) {
    this.linkValue = event.target.value
    this.linkInvalidValue = false
    if (OPENED_AT_ONCE.includes(event.inputType)) this.#openTheLink()
  }

  /**
   * The reader left the field after changing it (the field's `change`, not
   * every `focusout`: leaving a field whose document was closed or replaced
   * by a row must not open it again). A web address opens as the pasted
   * document; other text is rejected by the preview's trigger on the page,
   * and the field says why (Fn10).
   */
  linkLeft () {
    const link = this.linkValue.trim()
    if (link === '') return
    if (this.#isAWebAddress(link)) {
      this.#openTheLink()
      return
    }
    this.#run('checking the link', async () => {
      const reply = await PreviewManager.trigger(this.#applicationContext, { link })
      if (!this.#connected || this.linkValue.trim() !== link) return
      this.linkInvalidValue = reply instanceof EventRejected && reply.validationErrors.some(({ field }) => field === 'link')
    })
  }

  /** Opens the field's web address, unless it is the document already open from it. */
  #openTheLink () {
    const link = this.linkValue.trim()
    if (!this.#isAWebAddress(link)) return
    if (this.openFromValue === FROM_FIELD && this.openUrlValue === link) return
    this.#open(link, FROM_FIELD)
  }

  /**
   * @param {string} link
   * @returns {boolean} whether the preview's trigger takes it: an absolute http or https address
   */
  #isAWebAddress (link) {
    return new PreviewDownload({ link }, { sender: this.#applicationContext.sender }).validate()
  }

  // --- The open document ------------------------------------------------

  /**
   * A row was picked: its document opens, and the one open before closes.
   * Where documents open in place, picking the open row again folds it.
   *
   * @param {CustomEvent} event from the row, which carries its URL
   */
  openDocument (event) {
    const { url } = event.target.dataset
    if (this.constructor.opensInPlace && this.openFromValue === FROM_PAGE && this.openUrlValue === url) {
      this.closeDocument()
      return
    }
    this.#open(url, FROM_PAGE)
  }

  /** Close: nothing is open; focus goes back to the row or the field that opened it. */
  closeDocument () {
    this.#opened += 1
    this.#focusRowAfterRender = this.openFromValue === FROM_PAGE ? this.openUrlValue : null
    const field = this.openFromValue === FROM_FIELD
    this.openUrlValue = ''
    this.openFromValue = ''
    if (field) this.element.getRootNode().getElementById(`${this.element.id}-link`)?.focus()
  }

  /** "Try again": the same link is read again. */
  readAgain () {
    this.#open(this.openUrlValue, this.openFromValue)
  }

  /**
   * Opens a document: reading, then the preview's answer.
   *
   * @param {string} url
   * @param {string} from FROM_PAGE or FROM_FIELD
   */
  #open (url, from) {
    this.#opened += 1
    const opened = this.#opened
    this.phaseValue = READING
    this.previewValue = {}
    this.startFailedValue = false
    this.folderForSiteValue = false
    this.folderAsDefaultValue = false
    this.openUrlValue = url
    this.openFromValue = from
    this.#run('reading the link', () => this.#read(url, opened))
  }

  /**
   * @param {string} url
   * @param {number} opened which document it reads, so a late answer for another is ignored
   */
  async #read (url, opened) {
    const reply = await PreviewManager.trigger(this.#applicationContext, { link: url })
    if (!this.#stillOpen(opened)) return

    if (reply instanceof DownloadPreviewed) {
      const words = new PreviewWords(reply.preview, {})
      this.nameValue = reply.preview.name
      this.folderPathValue = reply.preview.folderPath
      this.previewValue = reply.preview
      this.phaseValue = words.blocking ? BLOCKED : READY
      // listed once per view, and again after the cloud failed, so a later document's picker may get them
      if (!words.blocking && [UNLISTED, UNAVAILABLE].includes(this.foldersStatusValue)) this.#run('listing the folders', () => this.#listFolders(null))
      return
    }
    this.phaseValue = reply instanceof NoAccount ? NO_ACCOUNT : FAILED
  }

  /**
   * @param {number} opened
   * @returns {boolean} whether the view is still there and that document still open
   */
  #stillOpen (opened) {
    return this.#connected && opened === this.#opened
  }

  /** @param {InputEvent} event the Name field's */
  nameChanged (event) {
    this.nameValue = event.target.value
  }

  // --- The folders ------------------------------------------------------

  /**
   * The picker opened a folder whose folders aren't listed yet.
   *
   * @param {CustomEvent} event its detail: `{ id }`
   */
  listFolder ({ detail: { id } }) {
    this.#run('listing the folders', () => this.#listFolders(id === MY_FILES.id ? null : id))
  }

  /**
   * Lists one level of folders, keeping those listed before. A failure at
   * any level makes the picker unavailable: the cloud can't be read now,
   * so the next ready form lists the top level again.
   *
   * @param {string|null} parentId null for the top level
   */
  async #listFolders (parentId) {
    const top = parentId === null
    if (top) {
      this.foldersStatusValue = LISTING
      this.folderLevelsValue = {}
    }
    try {
      const folders = await ListManager.call({ parentId })
      if (!this.#connected) return
      const level = folders.map(({ id, name, path, hasChildren }) => ({ id, name, path, hasChildren }))
      this.folderLevelsValue = { ...this.folderLevelsValue, [parentId ?? TOP_LEVEL]: level }
      if (top) this.foldersStatusValue = LISTED
    } catch (error) {
      if (!this.#connected) return
      this.foldersStatusValue = UNAVAILABLE
      // no account, or the cloud can't be reached: the picker says so; anything else is a bug, reported too
      if (!(error instanceof NoAccountError || error instanceof BaseApi.CloudError)) throw error
    }
  }

  /**
   * A folder was chosen; the proposed one again turns the flags off.
   *
   * @param {CustomEvent} event its detail: `{ id, path }`
   */
  folderChosen ({ detail: { path } }) {
    this.folderPathValue = path
    if (path !== this.previewValue.folderPath) return
    this.folderForSiteValue = false
    this.folderAsDefaultValue = false
  }

  /** @param {Event} event a flag's checkbox changed: its value names the flag */
  flagChanged ({ target: { value, checked } }) {
    if (value === 'folderForSite') this.folderForSiteValue = checked
    if (value === 'folderAsDefault') this.folderAsDefaultValue = checked
  }

  // --- Sending ----------------------------------------------------------

  /**
   * The form was sent: with a name, the download starts (UC8); with none,
   * the form shows Fn19's message and nothing is sent.
   */
  startDownload () {
    if (this.phaseValue !== READY || this.nameValue.trim() === '') return
    const opened = this.#opened
    this.startFailedValue = false
    this.phaseValue = STARTING
    this.#run('starting the download', () => this.#start(opened))
  }

  /** @param {number} opened the document it sends */
  async #start (opened) {
    const unusual = this.folderPathValue !== this.previewValue.folderPath
    const reply = await StartManager.trigger(this.#applicationContext, {
      link: this.openUrlValue,
      name: this.nameValue.trim(),
      folderPath: this.folderPathValue,
      folderForSite: unusual && this.folderForSiteValue,
      folderAsDefault: unusual && this.folderAsDefaultValue
    })
    if (!this.#stillOpen(opened)) return

    if (reply instanceof DownloadStarted) {
      this.downloadValue = reply.download
      this.attemptValue = reply.attempt
      this.phaseValue = STARTED
      return
    }
    if (reply instanceof NoAccount) {
      this.phaseValue = NO_ACCOUNT
      return
    }
    this.phaseValue = READY
    this.startFailedValue = true
  }

  // --- Other areas ------------------------------------------------------

  /** "Follow it in YoLeo": the started download, in Downloads. */
  followDownload () {
    this.dispatch('switch-section', { detail: { section: 'downloads', item: this.downloadValue.id } })
  }

  /** "Set up YoLeo": the Manager opens on the wizard. */
  openSetUp () {
    this.dispatch('switch-section', { detail: { section: 'pairing' } })
  }

  /**
   * "Change it in Configurations", in the size limit's check.
   *
   * @param {MouseEvent} event the link's: the layout switches sections, not the link
   */
  openConfigurations (event) {
    event.preventDefault()
    this.dispatch('switch-section', { detail: { section: 'configurations' } })
  }

  /** The layout's own `switchSection`: nothing to do before it. */
  switchSection () {}

  // --- Helpers --------------------------------------------------------------

  /** Once a closed row's form is gone, focus goes back to its title (side panel, Manager, popup). */
  openUrlValueChanged () {
    const url = this.#focusRowAfterRender
    if (url === null) return
    this.#focusRowAfterRender = null
    const row = [...this.element.querySelectorAll('[data-url]')].find(element => element.dataset.url === url)
    row?.querySelector('button')?.focus()
  }

  /**
   * Runs an action's work; an error nothing else handles goes to the
   * application's handler rather than becoming an unhandled rejection.
   *
   * @param {string} what what the work was doing, for the handler's log
   * @param {() => Promise<unknown>} work
   */
  #run (what, work) {
    work().catch(error => this.context.handleError(error, what))
  }
}
