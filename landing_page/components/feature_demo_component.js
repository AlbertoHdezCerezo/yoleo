import { keyed } from 'lit-html/directives/keyed.js'
import { BaseComponent, StimulusValueTypes, html, nothing } from '../../src/lib/ui_framework/index.js'
import { CardComponent } from '../../src/lib/ui_framework/components/card_component.js'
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
 * The steps of the demos drawn from the extension's components, played in a loop. The privacy and upcoming demos
 * are drawn once and move with CSS alone.
 *
 * @type {Record<string, DemoStep[]>}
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
  upcoming: []
}

/** With reduced motion, the one step each demo shows still: the one that says the most. */
const STILL_STEPS = { download: 'chosen', history: 'gone' }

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

/** The dot travelling along the upcoming demo's line, from the page to the document. */
const DOT = 'tw:absolute tw:-top-0.75 tw:size-2 tw:bg-ink tw:animate-yo-travel tw:motion-reduce:animate-none'

/** A document travelling along a line of the privacy demo, from md up; with reduced motion it rests halfway. */
const TRAVELLER = 'tw:max-md:hidden tw:absolute tw:top-[calc(50%-5px)] tw:w-2 tw:h-2.5 tw:bg-surface tw:border tw:border-ink ' +
  'tw:animate-yo-travel tw:motion-reduce:animate-none tw:motion-reduce:left-[calc(50%-4px)]'

/** The four panels of a comic, each popping in after the one before. */
const PANEL_DELAYS = ['tw:[animation-delay:0s]', 'tw:[animation-delay:0.4s]', 'tw:[animation-delay:0.8s]', 'tw:[animation-delay:1.2s]']

/**
 * The stage beside the Features list, where the picked feature is shown at
 * work. The first two demos are drawn with the extension's own components
 * and words, played as a loop of steps: the link widget's card opening the
 * folder picker and downloading to /YoLeo/Papers; the popup's Documents
 * downloading again a document gone from the tablet. The other two are drawn
 * once and move with CSS: a document's way from the website, through your
 * browser, to reMarkable, and nowhere else; and what is on the way.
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
      upcoming: () => FeatureDemoComponent.upcoming()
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
   * document travelling each line. On phones the line runs down the stage. Under it, where it never goes: no YoLeo
   * server, no trackers, no other clouds.
   *
   * @returns {import('lit-html').TemplateResult}
   */
  static privacy () {
    const stop = (icon, name, where, tile) => html`
      <div class="tw:flex tw:shrink-0 tw:items-center tw:max-md:w-56 tw:max-md:gap-4 tw:md:w-30 tw:md:flex-col tw:md:gap-3.5 tw:md:text-center">
        <div class="tw:flex tw:size-14 tw:shrink-0 tw:items-center tw:justify-center tw:border ${tile}">
          ${IconComponent.render({ size: 'large', values: { name: icon } })}
        </div>
        <div class="tw:flex tw:flex-col tw:gap-0.5">
          ${HeadingComponent.render({ tag: 'h4', size: 'xsmall', slots: { default: name } })}
          ${TextComponent.render({ font: 'ui', size: 'small', tone: 'hint', slots: { default: where } })}
        </div>
      </div>`
    const line = delay => html`
      <div class="tw:relative tw:flex tw:max-md:w-56 tw:max-md:h-8 tw:max-md:ps-7 tw:md:h-14 tw:md:flex-1 tw:md:items-center">
        <span class="tw:bg-ink tw:max-md:w-px tw:md:h-px tw:md:flex-1"></span><span class="${TRAVELLER} ${delay}"></span>
      </div>`
    const never = name => html`
      <span class="tw:flex tw:items-center tw:gap-1.5">
        ${IconComponent.render({ size: 'small', classes: 'tw:text-danger', values: { name: 'x' } })}
        ${TextComponent.render({ font: 'ui', size: 'mediumSmall', tone: 'muted', slots: { default: name } })}
      </span>`
    const rule = html`<span class="tw:h-px tw:w-8 tw:bg-line"></span>`
    return html`
      <div class="tw:flex tw:w-full tw:max-w-125 tw:flex-col tw:items-center tw:max-md:gap-10 tw:md:gap-14">
        <div class="tw:flex tw:w-full tw:max-md:flex-col tw:max-md:items-center tw:md:items-start">
          ${stop('globe', 'The website', 'where the link is', 'tw:bg-surface tw:border-line')}
          ${line('tw:[animation-delay:0s]')}
          ${stop('browser', 'Your browser', 'YoLeo, your history', 'tw:bg-ink tw:border-ink tw:text-on-ink tw:shadow-hard')}
          ${line('tw:[animation-delay:1s]')}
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
   * Two upcoming features, each a card with its picture: comics in CBR and
   * CBZ, whose panels pop in one by one; web pages turned into documents,
   * a dot travelling from the page to the document. And many more.
   *
   * @returns {import('lit-html').TemplateResult}
   */
  static upcoming () {
    const upcoming = (title, picture) => CardComponent.render({
      classes: { 'tw:border-line': false, 'tw:flex-1 tw:basis-45 tw:gap-2.5 tw:border-edge tw:shadow-hard': true },
      slots: {
        default: html`
          ${LabelComponent.render({ variant: 'emphasis', classes: 'tw:self-start', slots: { default: 'Upcoming' } })}
          ${picture}
          ${HeadingComponent.render({ tag: 'h4', size: 'xsmall', slots: { default: title } })}`
      }
    })
    const comic = html`
      <div class="tw:grid tw:w-23 tw:grid-cols-2 tw:grid-rows-[34px_34px] tw:gap-1">
        ${PANEL_DELAYS.map(delay => html`<span class="tw:border tw:border-edge tw:bg-sunk tw:animate-yo-pop tw:motion-reduce:animate-none ${delay}"></span>`)}
      </div>`
    const page = html`
      <div class="tw:flex tw:h-18 tw:items-center tw:gap-2">
        <span class="tw:flex tw:w-13 tw:flex-col tw:gap-1.25 tw:p-2 tw:border tw:border-line">
          ${['tw:w-full', 'tw:w-[90%]', 'tw:w-[95%]', 'tw:w-[60%]'].map(width => html`<span class="tw:h-0.75 tw:bg-hint ${width}"></span>`)}
        </span>
        <span class="tw:relative tw:w-10 tw:h-0.5 tw:bg-ink"><span class="${DOT}"></span></span>
        ${IconComponent.render({ values: { name: 'file' } })}
      </div>`
    return html`
      <div class="tw:flex tw:w-full tw:max-w-130 tw:flex-wrap tw:gap-4">
        ${upcoming('Comics: CBR and CBZ', comic)}
        ${upcoming('Web pages to documents', page)}
        ${TextComponent.render({ tag: 'p', classes: 'tw:basis-full tw:text-center tw:italic', tone: 'muted', slots: { default: '…and many more.' } })}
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
