import { keyed } from 'lit-html/directives/keyed.js'
import { BaseComponent, StimulusValueTypes, html, nothing } from '../../src/lib/ui_framework/index.js'
import { EyebrowComponent } from '../../src/lib/ui_framework/components/eyebrow_component.js'
import { FolderPickerComponent, PickerFolder } from '../../src/lib/ui_framework/components/folder_picker_component.js'
import { HeadingComponent } from '../../src/lib/ui_framework/components/heading_component.js'
import { IconComponent } from '../../src/lib/ui_framework/components/icon_component.js'
import { LabelComponent } from '../../src/lib/ui_framework/components/label_component.js'
import { ListComponent } from '../../src/lib/ui_framework/components/list_component.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'
import DocumentRow from '../../src/app/components/documents/document_row.js'
import { PanelFrameComponent } from '../../src/app/components/layout/panel_frame_component.js'
import { SectionComponent } from '../../src/app/components/layout/section_component.js'
import { WidgetCardComponent } from '../../src/app/components/new_download/widget_card_component.js'

/**
 * A step of a demo: what it shows, and for how long before the next.
 *
 * @typedef {object} DemoStep
 * @property {string} name
 * @property {number} duration in ms
 */

/**
 * The steps of the demos that play a loop: the two drawn from the extension's components, and the upcoming one.
 * The privacy demo is drawn once and moves with CSS alone.
 */
const STEPS = {
  download: [
    { name: 'ready', duration: 1800 },
    { name: 'choosing', duration: 1400 },
    { name: 'chosen', duration: 1200 },
    { name: 'folder', duration: 1400 },
    { name: 'starting', duration: 1000 },
    { name: 'started', duration: 3000 }
  ],
  history: [
    { name: 'gone', duration: 3200 },
    { name: 'downloading', duration: 1800 },
    { name: 'restored', duration: 3400 }
  ],
  privacy: [],
  upcoming: [
    { name: 'page', duration: 2000 },
    { name: 'reading', duration: 1600 },
    { name: 'document', duration: 1400 },
    { name: 'downloading', duration: 1800 },
    { name: 'done', duration: 2800 }
  ]
}

/** With reduced motion, the one step each demo shows still: the one that says the most. */
const STILL_STEPS = { download: 'chosen', history: 'gone', upcoming: 'done' }

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

/** Fades in what a step draws anew, unless motion is reduced. */
const ENTERS = 'tw:transition tw:duration-500 tw:ease-out tw:starting:opacity-0 tw:motion-safe:starting:translate-y-1 tw:motion-reduce:transition-none'

// ---- The download demo: the link widget's card, in the extension's words (WidgetCard's stories) ----

const TITLE = 'Attention Is All You Need'
const HEADER = { label: 'YoLeo', title: 'Send to reMarkable', menuLabel: 'More', closeLabel: 'Close' }
const MENU = {
  slots: {
    groups: [
      { slots: { items: [{ slots: { default: 'Hide marks on this site' } }, { slots: { default: 'Hide marks everywhere' } }] } },
      { slots: { items: [{ slots: { default: 'Open YoLeo' } }] } }
    ]
  }
}
const FOLDERS_LABEL = 'Folders on your reMarkable'
const FOLDERS_HINT = 'Only folders are listed, never your documents.'
const YOLEO = { id: 'yoleo', path: '/YoLeo' }
const PAPERS = { id: 'yoleo-papers', path: '/YoLeo/Papers' }

/** @returns {PickerFolder[]} My files › YoLeo › Papers, all listed: as many as fit under the card's field */
const folders = () => [new PickerFolder({
  id: 'root',
  name: 'My files',
  path: '/',
  children: [
    new PickerFolder({
      id: 'yoleo',
      name: 'YoLeo',
      path: '/YoLeo',
      children: [new PickerFolder({ id: 'yoleo-papers', name: 'Papers', path: '/YoLeo/Papers', children: [] })]
    })
  ]
})]

/**
 * The folder picker's popover, drawn over the card right under its Folder field, which starts 72px in and ends 224px
 * down: the browser's top layer, where the real one opens, is no place for a demo.
 */
const PICKER_PANEL = 'tw:absolute tw:start-18 tw:end-4 tw:top-57 tw:bg-surface tw:border tw:border-edge tw:shadow-hard'

// ---- The history demo: the popup on its Documents section, in the extension's words (PanelFrame's and DocumentRow's stories) ----

const ROW_MENU_LABEL = 'More actions'
const DOCUMENT_MENU = { label: ROW_MENU_LABEL, groups: [{ slots: { items: [{ slots: { default: 'Open the source link' } }] } }] }
const SKIMMING = 'Against Skimming'
const SKIMMING_FOLDER = '/YoLeo/Essays'
const SKIMMING_FACTS = 'PDF · 1.4 MB · 12 pages'

/** The popup's rail, in its order: each section's name and icon. */
const RAIL_SECTIONS = [
  ['newDownload', 'New download', 'plus'],
  ['downloads', 'Downloads', 'list'],
  ['documents', 'Documents', 'file'],
  ['notices', 'Notices', 'bell'],
  ['configurations', 'Configurations', 'sliders']
]

/** The popup at its own size (Q1), scaled to 65% on phones and 75% from md up, in a box the scaled size. */
const POPUP = 'tw:absolute tw:top-0 tw:left-0 tw:w-120 tw:h-150 tw:origin-top-left tw:scale-65 tw:md:scale-75 tw:border tw:border-edge'
const POPUP_BOX = 'tw:relative tw:shrink-0 tw:w-78 tw:h-97.5 tw:md:w-90 tw:md:h-112.5 tw:shadow-hard'

const FOOTER = { values: { version: '1.0.0' }, slots: { default: 'Not an official reMarkable product' } }

// ---- The privacy and upcoming demos ----

/**
 * A line of the privacy demo: dashes flowing from one stop to the next,
 * across from lg up and down the stage below it; still, with reduced motion.
 */
const FLOW = 'tw:max-lg:w-0.5 tw:max-lg:bg-[image:repeating-linear-gradient(180deg,var(--yo-ink)_0_4px,transparent_4px_8px)] ' +
  'tw:max-lg:animate-yo-flow-down tw:lg:h-0.5 tw:lg:flex-1 tw:lg:bg-[image:repeating-linear-gradient(90deg,var(--yo-ink)_0_4px,transparent_4px_8px)] ' +
  'tw:lg:animate-yo-flow tw:motion-reduce:animate-none'

/**
 * What a line of the privacy demo carries, opaque over its dashes: a file there, then its reply back, taking turns so
 * they never cross; down and up the line below lg. With reduced motion the file rests halfway and the reply is gone.
 */
const CARRIED = 'tw:absolute tw:flex tw:size-5 tw:items-center tw:justify-center tw:bg-sunk tw:[--yo-carried:20px] ' +
  'tw:[animation-fill-mode:backwards] tw:motion-reduce:animate-none tw:max-lg:left-[calc(1.75rem-9px)] tw:lg:top-[calc(50%-10px)]'
const THERE = 'tw:max-lg:animate-yo-carry-down tw:lg:animate-yo-carry ' +
  'tw:max-lg:motion-reduce:top-[calc(50%-10px)] tw:lg:motion-reduce:left-[calc(50%-10px)]'
const BACK = 'tw:max-lg:animate-yo-carry-up tw:lg:animate-yo-carry-back tw:text-hint tw:motion-reduce:hidden'

/** How each step of the upcoming demo reads, under its picture. */
const UPCOMING_CAPTIONS = {
  page: 'A web page, with its menus and ads',
  reading: 'YoLeo keeps the article alone',
  document: 'and makes it a document',
  downloading: 'Downloading to your reMarkable',
  done: 'On your reMarkable'
}

/** The upcoming demo's line, from the page to the tablet: dashes flowing across, still with reduced motion. */
const FLOW_ACROSS = 'tw:h-0.5 tw:flex-1 tw:bg-[image:repeating-linear-gradient(90deg,var(--yo-ink)_0_4px,transparent_4px_8px)] ' +
  'tw:animate-yo-flow tw:motion-reduce:animate-none'

/** A change from one step of the upcoming demo to the next, eased, unless motion is reduced. */
const MORPHS = 'tw:transition-all tw:duration-700 tw:ease-in-out tw:motion-reduce:transition-none'

/**
 * The stage beside the Features list, where the picked feature is shown at
 * work. The first two demos are drawn with the extension's own components
 * and words, played as a loop of steps: the link widget's card opening the
 * folder picker and downloading to /YoLeo/Papers; the popup's Documents
 * downloading again a document gone from the tablet. The privacy demo is
 * drawn once and moves with CSS: a document's way from the website, through
 * your browser, to reMarkable, and nowhere else. The upcoming one plays in
 * steps too: a web page turned into a document and downloaded to a
 * reMarkable.
 *
 * It is `inert`, out of the Tab order and hidden from screen readers: the
 * picked feature's sentence already says what it shows, and its buttons are
 * drawn, never pressed. With reduced motion it plays nothing and shows the
 * step that says the most.
 *
 * @example
 * Webpage.FeatureDemo.render({ demo: 'history' })
 */
export class FeatureDemoComponent extends BaseComponent {
  /** @type {ReturnType<typeof setTimeout> | undefined} the next step's */
  #timer

  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:relative tw:flex tw:items-center tw:justify-center tw:max-md:h-114 tw:md:h-120 tw:max-md:px-2 tw:md:px-4 tw:overflow-hidden ' +
      'tw:bg-sunk tw:border tw:border-line tw:text-ink tw:font-ui tw:text-sm ' +
      // a demo fades in when its feature is picked
      'tw:transition-opacity tw:duration-300 tw:starting:opacity-0 tw:motion-reduce:transition-none')
    this.attribute({ inert: true })
    // the look is the demo's, drawn in the template
    this.variants('demo', { download: '', history: '', privacy: '', upcoming: '' }, { default: 'download' })
    // set by the demo itself: the step it shows now
    this.value('step', StimulusValueTypes.Number, { default: 0 })
  }

  /**
   * @this {import('../../src/lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const step = STEPS[this.demo][this.step]?.name
    return {
      download: () => FeatureDemoComponent.download(this, step),
      history: () => FeatureDemoComponent.history(this, step),
      privacy: () => FeatureDemoComponent.privacy(),
      upcoming: () => FeatureDemoComponent.upcoming(step)
    }[this.demo]()
  }

  /**
   * The link widget's card: ready in /YoLeo, the folder picker open, Papers
   * chosen, the card in /YoLeo/Papers, the download starting, then started.
   *
   * @param {import('../../src/lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} demo
   * @param {string} step
   * @returns {import('lit-html').TemplateResult}
   */
  static download (demo, step) {
    const folder = ['ready', 'choosing', 'chosen'].includes(step) ? YOLEO : PAPERS
    const phase = { starting: 'starting', started: 'started' }[step] ?? 'ready'
    const card = WidgetCardComponent.render({
      id: `${demo.id}-card`,
      // as wide as the stage allows, up to its 360px, rather than the window less 16px
      classes: { 'tw:w-[360px]': false, 'tw:max-w-[calc(100vw-16px)]': false, 'tw:w-full tw:max-w-90': true },
      values: HEADER,
      slots: {
        menu: MENU,
        form: {
          phase,
          slots: {
            preview: { values: { title: TITLE, facts: ['PDF', '2.2 MB', '15 pages'], site: 'arxiv.org', readingLabel: 'Reading the document…' } },
            name: {
              layout: 'horizontal',
              labelWidth: 'narrow',
              slots: { label: 'Name', textInput: { variant: 'inPlace', values: { value: TITLE } } }
            },
            folder: {
              layout: 'horizontal',
              labelWidth: 'narrow',
              slots: {
                label: 'Folder',
                folderPicker: {
                  values: { path: folder.path, selectedId: folder.id, treeLabel: FOLDERS_LABEL, loadingText: 'Loading folders' },
                  props: { folders: folders() },
                  slots: { hint: FOLDERS_HINT }
                }
              }
            },
            submit: { values: { loadingAnnouncement: 'Starting the download' }, slots: { default: 'Download to reMarkable' } },
            outcome: {
              slots: {
                title: 'Download started',
                details: { slots: { items: [{ slots: { term: 'Name', default: TITLE } }, { slots: { term: 'Folder', default: PAPERS.path } }] } },
                default: 'You can keep reading: YoLeo carries on and tells you when it’s on your reMarkable.',
                follow: 'Follow it in YoLeo'
              }
            }
          }
        }
      }
    })
    const choosing = ['choosing', 'chosen'].includes(step)
    const picker = choosing
      ? html`<div class="${PICKER_PANEL} ${ENTERS}">${FolderPickerComponent.render({
          id: `${demo.id}-picker`,
          presentation: 'tree',
          // YoLeo open from the start, so choosing Papers changes the selection alone
          values: { selectedId: step === 'chosen' ? PAPERS.id : YOLEO.id, openFolderIds: [YOLEO.id], treeLabel: FOLDERS_LABEL, loadingText: 'Loading folders' },
          props: { folders: folders() },
          slots: { hint: FOLDERS_HINT }
        })}</div>`
      : nothing
    // at the top of the stage, so the open folders fit under the card's field
    // the card drawn anew, faded in, when the download has started
    return html`<div class="tw:relative tw:self-start tw:w-full tw:max-w-90 tw:mt-6">${keyed(phase === 'started', html`<div class="${ENTERS}">${card}</div>`)}${picker}</div>`
  }

  /**
   * The popup on its Documents section: a document downloaded just now, on
   * the reMarkable; another downloaded a week ago and gone from it, with
   * Download again. Then the download running (the rail's Downloads count),
   * and the document back on the reMarkable.
   *
   * @param {import('../../src/lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} demo
   * @param {string} step
   * @returns {import('lit-html').TemplateResult}
   */
  static history (demo, step) {
    const onTheRemarkable = (key, title, folder, facts, sent) => DocumentRow.forDocument('onYourRemarkable').itemWith({
      id: `${demo.id}-${key}`,
      title,
      folder,
      facts,
      word: 'On your reMarkable',
      sent,
      selectLabel: `Select ${title}`,
      // their Rename and Move left in the menu, so Download again stands out
      inline: false,
      menu: DOCUMENT_MENU
    })
    const skimming = step === 'restored'
      ? onTheRemarkable('skimming', SKIMMING, SKIMMING_FOLDER, SKIMMING_FACTS, 'Sent just now')
      : DocumentRow.forDocument('gone').itemWith({
        id: `${demo.id}-skimming`,
        title: SKIMMING,
        facts: SKIMMING_FACTS,
        word: 'Gone from your reMarkable',
        sent: 'Sent 3 Dec',
        explanation: 'Deleted on the tablet or in the cloud.',
        selectLabel: `Select ${SKIMMING}`,
        actions: { sendAgain: { label: 'Download again', press: demo.boundMethodToChildComponent('ignore') } },
        menu: DOCUMENT_MENU
      })
    const items = [onTheRemarkable('attention', TITLE, PAPERS.path, 'PDF · 2.2 MB · 15 pages', 'Sent just now'), skimming]
    const rail = {
      values: { label: 'YoLeo', profileLabel: 'Profile and preferences' },
      slots: {
        avatar: { values: { name: '' } },
        items: RAIL_SECTIONS.map(([key, label, icon]) => ({
          tag: 'button',
          current: key === 'documents',
          values: { label, icon, count: key === 'downloads' && step === 'downloading' ? 1 : 0 }
        })),
        cloudStatus: { values: { state: 'connected', label: 'reMarkable cloud: connected' } }
      }
    }
    const section = SectionComponent.render({
      surface: 'popup',
      slots: {
        header: { slots: { title: 'Documents' } },
        // a fresh list each time a row changes, faded in
        default: keyed(step === 'restored', html`<div class="${ENTERS}">${ListComponent.render({ aria: { label: 'Documents' }, slots: { items } })}</div>`)
      }
    })
    // the popup at its 480×600, scaled down to the stage
    return html`
      <div class="${POPUP_BOX}">
        <div class="${POPUP}">
          ${PanelFrameComponent.render({ id: `${demo.id}-popup`, surface: 'popup', slots: { rail, default: section, footer: FOOTER } })}
        </div>
      </div>`
  }

  /**
   * The way a document goes, in a straight line: from the website, through
   * your browser, where YoLeo and your history are, to reMarkable, a
   * file travelling each line on dashes flowing along it, then its reply
   * going back: the link asked for, the document received. Below lg, where the stage is narrow, the line runs down it. Under it, where it never goes: no YoLeo
   * server, no trackers, no other clouds.
   *
   * @returns {import('lit-html').TemplateResult}
   */
  static privacy () {
    const stop = (icon, name, where, tile) => html`
      <div class="tw:flex tw:shrink-0 tw:items-center tw:max-lg:w-56 tw:max-lg:gap-4 tw:lg:w-30 tw:lg:flex-col tw:lg:gap-3.5 tw:lg:text-center">
        <div class="tw:flex tw:size-14 tw:shrink-0 tw:items-center tw:justify-center tw:border ${tile}">
          ${IconComponent.render({ size: 'large', values: { name: icon } })}
        </div>
        <div class="tw:flex tw:flex-col tw:gap-0.5">
          ${HeadingComponent.render({ tag: 'h4', size: 'xsmall', slots: { default: name } })}
          ${TextComponent.render({ font: 'ui', size: 'small', tone: 'hint', slots: { default: where } })}
        </div>
      </div>`
    const line = (reply, delay) => html`
      <div class="tw:relative tw:flex tw:max-lg:w-56 tw:max-lg:h-12 tw:max-lg:ps-7 tw:lg:h-14 tw:lg:flex-1 tw:lg:items-center">
        <span class="${FLOW}"></span>
        <span class="${CARRIED} ${THERE} ${delay}">${IconComponent.render({ values: { name: 'file' } })}</span>
        <span class="${CARRIED} ${BACK} ${delay}">${IconComponent.render({ values: { name: reply } })}</span>
      </div>`
    const never = name => html`
      <span class="tw:flex tw:items-center tw:gap-1.5">
        ${IconComponent.render({ size: 'small', classes: 'tw:text-danger', values: { name: 'x' } })}
        ${TextComponent.render({ font: 'ui', size: 'mediumSmall', tone: 'muted', slots: { default: name } })}
      </span>`
    const rule = html`<span class="tw:h-px tw:w-8 tw:bg-line"></span>`
    return html`
      <div class="tw:flex tw:w-full tw:max-w-125 tw:flex-col tw:items-center tw:max-lg:gap-10 tw:lg:gap-14">
        <div class="tw:flex tw:w-full tw:max-lg:flex-col tw:max-lg:items-center tw:lg:items-start">
          ${stop('link', 'The website', 'where the link is', 'tw:bg-surface tw:border-line')}
          ${line('link', 'tw:[animation-delay:0s]')}
          ${stop('browser', 'Your browser', 'YoLeo, your history', 'tw:bg-ink tw:border-ink tw:text-on-ink tw:shadow-hard')}
          ${line('check', 'tw:[animation-delay:1.44s]')}
          ${stop('tablet', 'reMarkable', 'your cloud and tablet', 'tw:bg-surface tw:border-line')}
        </div>
        <div class="tw:flex tw:flex-col tw:items-center tw:gap-3">
          <div class="tw:flex tw:items-center tw:gap-3">${rule}${EyebrowComponent.render({ slots: { default: 'Nowhere else' } })}${rule}</div>
          <div class="tw:flex tw:flex-wrap tw:justify-center tw:gap-x-5 tw:gap-y-2">
            ${never('No YoLeo server')}${never('No trackers')}${never('No other clouds')}
          </div>
        </div>
      </div>`
  }

  /**
   * An upcoming feature, web pages turned into documents, played in steps:
   * a browser window, its page with menus and ads; the ads and menus going,
   * the article left; the window narrowing and growing into a portrait
   * page, a document with a folded corner; the document downloading to a reMarkable;
   * on it. And many more.
   *
   * @param {string} step
   * @returns {import('lit-html').TemplateResult}
   */
  static upcoming (step) {
    const at = steps => steps.includes(step)
    const isDocument = at(['document', 'downloading', 'done'])
    const lines = widths => widths.map(width => html`<span class="tw:block tw:h-1 tw:shrink-0 tw:bg-hint ${width}"></span>`)
    // a browser window, landscape, that narrows and grows into a portrait page
    const shape = isDocument
      ? 'tw:w-24 tw:h-32 tw:lg:w-28 tw:lg:h-37 tw:border-ink tw:shadow-hard'
      : 'tw:w-36 tw:h-27 tw:lg:w-48 tw:lg:h-32 tw:border-line'
    const chrome = isDocument ? 'tw:h-0 tw:opacity-0 tw:border-b-0' : 'tw:h-5 tw:border-b'
    const aside = at(['page']) ? 'tw:w-10 tw:opacity-100 tw:ms-2.5' : 'tw:w-0 tw:opacity-0 tw:ms-0'
    const page = html`
      <div class="tw:relative tw:flex tw:shrink-0 tw:flex-col tw:overflow-hidden tw:bg-surface tw:border ${MORPHS} ${shape}">
        <div class="tw:flex tw:shrink-0 tw:items-center tw:gap-1 tw:px-1.5 tw:bg-sunk tw:border-line tw:overflow-hidden ${MORPHS} ${chrome}">
          ${[1, 2, 3].map(() => html`<span class="tw:size-1 tw:shrink-0 tw:border tw:border-hint"></span>`)}
          <span class="tw:ms-1.5 tw:h-2 tw:flex-1 tw:bg-surface tw:border tw:border-line"></span>
        </div>
        <div class="tw:flex tw:flex-1 tw:min-h-0 tw:p-2.5">
          <div class="tw:flex tw:flex-1 tw:flex-col tw:gap-1.5 tw:min-w-0">
            <span class="tw:block tw:h-1.5 tw:w-4/5 tw:shrink-0 tw:bg-ink"></span>
            ${lines(['tw:w-full', 'tw:w-11/12', 'tw:w-full'])}
            <span class="tw:block tw:h-6 tw:shrink-0 tw:bg-line"></span>
            ${lines(['tw:w-full', 'tw:w-5/6', 'tw:w-full', 'tw:w-2/3'])}
          </div>
          <div class="tw:flex tw:shrink-0 tw:flex-col tw:gap-1.5 tw:overflow-hidden ${MORPHS} ${aside}">
            <span class="tw:block tw:h-12 tw:bg-line"></span>
            <span class="tw:block tw:h-8 tw:bg-line"></span>
          </div>
        </div>
        <span class="tw:absolute tw:top-0 tw:end-0 tw:size-3.5 tw:bg-sunk tw:border-s tw:border-b tw:border-ink ${MORPHS}
          ${isDocument ? 'tw:opacity-100' : 'tw:opacity-0'}"></span>
        ${isDocument
          ? html`<span class="tw:absolute tw:end-1.5 tw:bottom-1.5 ${ENTERS}">${LabelComponent.render({ size: 'small', slots: { default: 'PDF' } })}</span>`
          : nothing}
      </div>`
    const line = html`
      <div class="tw:relative tw:flex tw:h-5 tw:min-w-8 tw:flex-1 tw:items-center tw:mx-2 tw:lg:mx-3">
        <span class="${FLOW_ACROSS}"></span>
        ${step === 'downloading'
          ? html`<span class="tw:absolute tw:flex tw:size-5 tw:items-center tw:justify-center tw:bg-sunk tw:[--yo-carried:20px] tw:animate-yo-carry tw:[animation-duration:3.6s]">
              ${IconComponent.render({ values: { name: 'file' } })}
            </span>`
          : nothing}
      </div>`
    const tablet = html`
      <div class="tw:flex tw:w-20 tw:lg:w-24 tw:aspect-[3/4] tw:shrink-0 tw:flex-col tw:bg-surface tw:border-2 tw:border-ink tw:p-2">
        <div class="tw:flex tw:flex-1 tw:flex-col tw:gap-1.5 tw:p-1.5 tw:border tw:border-line ${MORPHS} ${step === 'done' ? 'tw:opacity-100' : 'tw:opacity-0'}">
          <span class="tw:block tw:h-1.5 tw:w-4/5 tw:bg-ink"></span>
          ${lines(['tw:w-full', 'tw:w-11/12', 'tw:w-full', 'tw:w-5/6', 'tw:w-2/3'])}
        </div>
      </div>`
    return html`
      <div class="tw:flex tw:w-full tw:max-w-110 tw:flex-col tw:items-center tw:gap-5">
        ${LabelComponent.render({ variant: 'emphasis', slots: { default: 'Upcoming' } })}
        <div class="tw:flex tw:w-full tw:items-center">${page}${line}${tablet}</div>
        <div class="tw:flex tw:flex-col tw:items-center tw:gap-1 tw:text-center">
          ${HeadingComponent.render({ tag: 'h4', size: 'xsmall', slots: { default: 'Web pages to documents' } })}
          ${TextComponent.render({ font: 'ui', size: 'small', tone: step === 'done' ? 'success' : 'hint', slots: { default: UPCOMING_CAPTIONS[step] } })}
        </div>
        ${TextComponent.render({ tag: 'p', classes: 'tw:italic', tone: 'muted', slots: { default: '…and many more.' } })}
      </div>`
  }

  /** Starts the loop, or, with reduced motion, shows the demo's still step. */
  connect () {
    const steps = STEPS[this.demoValue]
    if (steps.length === 0) return
    if (window.matchMedia(REDUCED_MOTION).matches) {
      this.stepValue = steps.findIndex(({ name }) => name === STILL_STEPS[this.demoValue])
      return
    }
    this.#scheduleNextStep()
  }

  disconnect () {
    clearTimeout(this.#timer)
  }

  /** The demo's buttons are drawn, never pressed (it is inert); a row's inline actions still need a method to name. */
  ignore () {}

  /** After the step's time, the next step, back to the first after the last. */
  #scheduleNextStep () {
    const steps = STEPS[this.demoValue]
    this.#timer = setTimeout(() => {
      this.stepValue = (this.stepValue + 1) % steps.length
      this.#scheduleNextStep()
    }, steps[this.stepValue].duration)
  }
}
