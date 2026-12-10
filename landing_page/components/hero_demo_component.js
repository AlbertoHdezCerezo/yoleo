import { BaseComponent, html, nothing, StimulusValueTypes } from '../../src/lib/ui_framework/index.js'
import { ButtonComponent } from '../../src/lib/ui_framework/components/button_component.js'
import { CounterComponent } from '../../src/lib/ui_framework/components/counter_component.js'
import { PickerFolder } from '../../src/lib/ui_framework/components/folder_picker_component.js'
import { HeadingComponent } from '../../src/lib/ui_framework/components/heading_component.js'
import { IconComponent } from '../../src/lib/ui_framework/components/icon_component.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'
import { LinkMarkComponent } from '../../src/app/components/new_download/link_mark_component.js'
import { WidgetCardComponent } from '../../src/app/components/new_download/widget_card_component.js'
import { Preview } from '../../src/app/downloads/preview.js'
import { PreviewManager } from '../../src/app/managers/downloads/preview_manager.js'
import { ScriptedCalls } from '../../src/app/managers/scripted_calls.js'
import { BYTES_IN_A_MEGABYTE, DownloadConfiguration } from '../../src/app/models/download_configuration.js'
import { INSTALL_ID } from '../lib/stores.js'
import { CalloutComponent } from './callout_component.js'

/** The document the demo sends: its name is the last part of the path, as YoLeo names a download (DL-4). */
const LINK = 'https://arxiv.org/pdf/Attention%20Is%20All%20You%20Need.pdf'

/** The folder the demo's configuration for arxiv.org proposes. */
const FOLDER_PATH = '/YoLeo/Papers'

/** What reading the file would find: a PDF of about 2.2 MB. */
const FORMAT = 'pdf'
const SIZE = 2_215_244

/** How long the scripted cloud takes to read the document, and to start the download, in milliseconds. */
const READING_TIME = 900
const STARTING_TIME = 1200

/** The steps, in order: the rail's label and what the callout says. */
const STEPS = [
  {
    label: 'Find a link',
    title: 'YoLeo marks the document',
    text: 'A small square appears beside every link to a PDF or EPUB. Point at the link and it grows into YoLeo\'s Y.',
    next: 'Click the mark'
  },
  { label: 'Click the mark', title: 'The card opens where you read', text: 'YoLeo reads the document first: its name, format and size.', next: 'Next' },
  { label: 'Check the folder', title: 'Name and folder, ready', text: 'YoLeo proposes the folder you used for this website. Change it, or leave it.', next: 'Next' },
  { label: 'Download', title: 'Press Download', text: 'Your second and last click. Then close the card and keep reading.', next: 'Press Download' },
  { label: 'On your reMarkable', title: 'It is on your reMarkable', text: `A few seconds later it is in ${FOLDER_PATH}, ready for your pen.` }
]

const LAST_STEP = STEPS.length - 1
const OPEN_CARD = 1
const CHECK_FOLDER = 2
const DOWNLOAD = 3

/**
 * Where each step's callout sits from md, beside what it points at, as
 * complete literal classes for Tailwind's scanner: the first under the
 * marked link, pointing up at the mark, over the essay's filler; the card's steps from
 * the right until lg, where the window leaves room beside the card; the
 * last one from the right, by the reMarkable. Below md it sits under the
 * browser window.
 */
const CALLOUT_PLACES = [
  'tw:md:left-55 tw:md:top-71',
  'tw:md:right-4 tw:lg:right-auto tw:lg:left-111 tw:md:top-68',
  'tw:md:right-4 tw:lg:right-auto tw:lg:left-111 tw:md:top-115',
  'tw:md:right-4 tw:lg:right-auto tw:lg:left-111 tw:md:top-128',
  'tw:md:right-53 tw:md:top-105'
]

/**
 * The rail's other steps, invisible Buttons with a border: in ink once
 * passed, muted ahead. On phones they show only their number.
 */
/** The side of each step's callout its arrow sits on, facing what it points at. */
const ARROWS = ['up', 'left', 'left', 'left', 'right']

const PASSED_OR_AHEAD = {
  passed: { 'tw:border-transparent': false, 'tw:border-edge tw:max-md:pr-2': true },
  ahead: { 'tw:border-transparent': false, 'tw:text-ink': false, 'tw:border-line tw:text-ink-muted tw:max-md:pr-2': true }
}

/** The dashed ring round what the current step asks for. */
const RING = 'tw:outline-2 tw:outline-dashed tw:outline-offset-4 tw:outline-hint'

/** Comes in once, sliding a little, unless the reader asked for less motion. */
const ENTERS = 'tw:transition tw:duration-300 tw:starting:opacity-0 tw:motion-safe:starting:translate-x-6'

/**
 * A Preview of the demo's link whose file was read without a network: the
 * name, the site and the folder come from the product's own Preview and
 * DownloadConfiguration; the format and size, from the script.
 */
class ScriptedPreview extends Preview {
  constructor () {
    super({
      link: LINK,
      configuration: new DownloadConfiguration({ kind: 'site', site: 'arxiv.org', folderPath: FOLDER_PATH }),
      sentBefore: null
    })
  }

  /** @returns {import('../../src/app/downloads/preview.js').PreviewRecord} */
  toObject () {
    return { ...super.toObject(), format: FORMAT, size: SIZE }
  }
}

/**
 * What `Downloads.Preview` answers in the demo: the scripted preview, after a moment of reading.
 *
 * @returns {Promise<ScriptedPreview>}
 */
const previewFromScript = () => new Promise(resolve => setTimeout(() => resolve(new ScriptedPreview()), READING_TIME))

/** @returns {PickerFolder[]} the folders on the demo's reMarkable, all listed, so the picker waits for nothing */
const folders = () => [new PickerFolder({
  id: 'root',
  name: 'My files',
  path: '/',
  children: [
    new PickerFolder({ id: 'books', name: 'Books', path: '/Books', children: [] }),
    new PickerFolder({
      id: 'yoleo',
      name: 'YoLeo',
      path: '/YoLeo',
      children: [new PickerFolder({ id: 'yoleo-papers', name: 'Papers', path: FOLDER_PATH, children: [] })]
    })
  ]
})]

/**
 * @param {import('../../src/app/downloads/preview.js').PreviewRecord} preview
 * @returns {string[]} the format and the size, as the card shows them: `['PDF', '2.2 MB']`
 */
const factsOf = ({ format, size }) => [format.toUpperCase(), `${(size / BYTES_IN_A_MEGABYTE).toFixed(1)} MB`]

/**
 * The card's download form for the step: reading until the preview comes,
 * then ready, starting while Download works, and started on the last step.
 *
 * @param {object} state
 * @param {number} state.step
 * @param {import('../../src/app/downloads/preview.js').PreviewRecord | {}} state.preview
 * @param {boolean} state.starting
 * @param {Function} send what pressing Download runs
 * @returns {object} DownloadForm's options
 */
const formFor = ({ step, preview, starting }, send) => {
  const read = 'name' in preview
  const phase = !read ? 'reading' : step === LAST_STEP ? 'started' : starting ? 'starting' : 'ready'
  const name = read ? preview.name : ''
  const folderPath = read ? preview.folderPath : ''
  return {
    phase,
    slots: {
      preview: {
        values: { title: name, facts: read ? factsOf(preview) : [], site: read ? preview.site : '', format: read ? preview.format : '', readingLabel: 'Reading the document…' }
      },
      name: { layout: 'horizontal', labelWidth: 'narrow', slots: { label: 'Name', textInput: { variant: 'inPlace', values: { value: name } } } },
      folder: {
        layout: 'horizontal',
        labelWidth: 'narrow',
        classes: { [RING]: step === CHECK_FOLDER },
        slots: {
          label: 'Folder',
          folderPicker: {
            values: { path: folderPath, selectedId: 'yoleo-papers', treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
            props: { folders: folders() },
            slots: { hint: 'Only folders are listed, never your documents.' }
          }
        }
      },
      submit: {
        classes: { [RING]: step === DOWNLOAD && !starting },
        values: { loadingAnnouncement: 'Starting the download' },
        slots: { default: 'Download to reMarkable' }
      },
      outcome: {
        slots: {
          title: 'Download started',
          details: { slots: { items: [{ slots: { term: 'Name', default: name } }, { slots: { term: 'Folder', default: folderPath } }] } },
          default: 'You can keep reading: YoLeo carries on and tells you when it is on your reMarkable.',
          follow: 'Follow it in YoLeo'
        }
      }
    },
    actions: { send }
  }
}

/**
 * The guided demo in the landing page's hero (G1): a browser window with an
 * article, in which the extension's own LinkMark and WidgetCard send a
 * document to a reMarkable in five steps, one at a time, as the reader
 * moves on. Nothing plays by itself.
 *
 * Above the window, a rail of the five steps joined by arrows; each step is
 * a button that goes to it. Each step has a Callout beside what it points at
 * with a button that moves on; the mark and the card's Download button move
 * on too. On the last step a reMarkable slides in, and the callout leads to
 * the store band. On phones the rail shows the numbers and the current
 * step's name, and the callout sits under the window.
 *
 * The card is fed as the extension feeds it: the demo calls the page manager
 * `Downloads.Preview`, which answers from a script while the demo is on the
 * page (ScriptedCalls), so the card can't drift from the product. Nothing is
 * fetched and nothing is stored.
 *
 * @example
 * Webpage.HeroDemo.render({ id: 'demo' })
 */
export class HeroDemoComponent extends BaseComponent {
  /** @type {ScriptedCalls | null} */
  #calls = null
  /** @type {number | null} */
  #timer = null
  /** @type {Promise<Preview> | null} what Downloads.Preview answers, asked once */
  #reading = null
  /** @type {boolean} whether the focus was in the demo when the step last changed */
  #hadFocus = false

  static {
    this.defaultTag('div', { allowed: ['div'] })
    this.classes('tw:flex tw:flex-col tw:gap-8')
    // the current step, from 0
    this.value('step', StimulusValueTypes.Number, { default: 0 })
    // the PreviewRecord Downloads.Preview gave; empty until it answers
    this.value('preview', StimulusValueTypes.Object, { default: {} })
    // whether the pointer is on the marked link, which wakes its mark, as on any web page
    this.value('pointing', StimulusValueTypes.Boolean, { default: false })
    // whether Download was pressed and the download is starting
    this.value('starting', StimulusValueTypes.Boolean, { default: false })

    this.validates('stepMustBeOneOfTheSteps')
  }

  /**
   * @param {import('../../src/lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean}
   */
  static stepMustBeOneOfTheSteps ({ step }) {
    return Number.isInteger(step) && step >= 0 && step <= LAST_STEP
  }

  /**
   * The rail, then the window with the article, the card from the second
   * step, the reMarkable on the last, and the step's callout.
   *
   * @this {import('../../src/lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const step = STEPS[this.step]
    const last = this.step === LAST_STEP
    return html`
      <ol class="tw:m-0 tw:p-0 tw:list-none tw:flex tw:flex-wrap tw:items-center tw:justify-center tw:gap-1 tw:md:gap-2">
        ${STEPS.map((rail, index) => HeroDemoComponent.railStep.call(this, rail, index))}
      </ol>
      <div class="tw:relative tw:w-full tw:max-w-250 tw:mx-auto">
        <div class="tw:relative">
          ${HeroDemoComponent.browserWindow.call(this)}
          ${last ? HeroDemoComponent.tablet() : nothing}
        </div>
        ${CalloutComponent.render({
          id: `${this.id}-callout`,
          arrow: ARROWS[this.step],
          // the next step's words are read out as the reader moves on
          aria: { live: 'polite' },
          classes: `tw:mt-12 tw:md:mt-0 tw:md:absolute tw:z-30 ${CALLOUT_PLACES[this.step]}`,
          slots: {
            step: `Step ${this.step + 1} of ${STEPS.length}`,
            title: step.title,
            default: step.text,
            action: last
              ? { tag: 'a', attributes: { href: `#${INSTALL_ID}` }, slots: { default: 'Get YoLeo', leadingVisual: { values: { name: 'download' } } } }
              : {
                  slots: { default: step.next, trailingVisual: { values: { name: 'arrow-right' } } },
                  actions: { press: this.boundMethodToChildComponent('next') }
                }
          }
        })}
      </div>`
  }

  /**
   * One step of the rail: a button with its number and name, then an arrow
   * to the next. On phones only the current step shows its name (the others keep it for
   * screen readers), and the arrows give way, so the rail keeps to one line.
   *
   * @this {import('../../src/lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @param {{ label: string }} rail
   * @param {number} index
   * @returns {import('lit-html').TemplateResult}
   */
  static railStep ({ label }, index) {
    const current = index === this.step
    const reached = index <= this.step
    return html`
      <li class="tw:flex tw:items-center tw:gap-1 tw:md:gap-2">
        ${ButtonComponent.render({
          variant: current ? 'primary' : 'invisible',
          classes: { 'tw:px-3.5': false, 'tw:pl-2 tw:pr-3': true, ...(current ? {} : PASSED_OR_AHEAD[reached ? 'passed' : 'ahead']) },
          aria: { current: current ? 'step' : null },
          slots: {
            default: html`${CounterComponent.render({ variant: current ? 'inverse' : 'default', values: { count: index + 1, srText: `Step ${index + 1}:` } })} <span class="${current ? '' : 'tw:max-md:sr-only'}">${label}</span>`
          },
          actions: { press: this.boundMethodToChildComponent('goTo') }
        })}
        ${index < LAST_STEP
          ? IconComponent.render({ classes: index < this.step ? 'tw:text-ink tw:max-md:hidden' : 'tw:text-hint tw:max-md:hidden', values: { name: 'arrow-right' } })
          : nothing}
      </li>`
  }

  /**
   * The browser window: its bar with the address, and the article.
   *
   * @this {import('../../src/lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static browserWindow () {
    const square = html`<span class="tw:size-2.5 tw:border tw:border-edge"></span>`
    return html`
      <div class="tw:bg-surface tw:border tw:border-edge tw:shadow-hard">
        <div class="tw:flex tw:items-center tw:gap-3 tw:px-3.5 tw:py-2.5 tw:bg-sunk tw:border-b tw:border-line">
          ${this.htmlTag('span', { classes: 'tw:flex tw:gap-1.5', aria: { hidden: true } }).render(html`${square}${square}${square}`)}
          <span class="tw:flex tw:flex-1 tw:min-w-0 tw:items-center tw:gap-2 tw:h-6.5 tw:px-2.5 tw:bg-surface tw:border tw:border-line tw:text-hint">
            ${IconComponent.render({ values: { name: 'globe' } })}
            ${TextComponent.render({ font: 'ui', size: 'mediumSmall', tone: 'hint', truncate: 'oneLine', slots: { default: 'thereadingroom.example/essays/machines-that-read' } })}
          </span>
        </div>
        ${HeroDemoComponent.article.call(this)}
      </div>`
  }

  /**
   * The web page the reader is on: a small journal with its masthead, an
   * essay and, from md, a sidebar listing its papers. Everything but the
   * document links is muted, so the links, the mark and the callout stand
   * out. The first link carries the mark, and the card opens under it from
   * the second step.
   *
   * @this {import('../../src/lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static article () {
    const link = (words, size = 'large') => TextComponent.render({ size, weight: 'semibold', classes: 'tw:underline tw:underline-offset-3', slots: { default: words } })
    const paragraph = (words, classes = '') => TextComponent.render({ tag: 'p', size: 'large', tone: 'hint', classes, slots: { default: words } })
    const open = this.step >= OPEN_CARD
    const marked = this.htmlTag('span', {
      stimulus: [this.stimulus.action('pointerenter', 'pointAtLink'), this.stimulus.action('pointerleave', 'leaveLink')]
    })
    return html`
      <div class="tw:flex tw:items-center tw:justify-between tw:gap-6 tw:px-5 tw:py-3.5 tw:md:px-12 tw:border-b tw:border-line">
        ${TextComponent.render({ size: 'large', weight: 'semibold', tone: 'hint', classes: 'tw:md:text-xl', slots: { default: 'The Reading Room' } })}
        <span class="tw:flex tw:gap-6 tw:max-md:hidden" aria-hidden="true">
          ${['Essays', 'Papers', 'Newsletter', 'About'].map(item => TextComponent.render({ font: 'ui', size: 'mediumSmall', tone: 'hint', slots: { default: item } }))}
        </span>
      </div>
      <div class="tw:flex tw:gap-14 tw:px-5 tw:pt-6 tw:pb-8 tw:md:px-12 tw:md:pt-8 tw:md:pb-14 tw:md:min-h-150">
        <div class="tw:flex-1 tw:min-w-0">
          ${TextComponent.render({ tag: 'p', font: 'ui', size: 'small', tone: 'hint', slots: { default: 'Essays › Machine learning' } })}
          ${HeadingComponent.render({ tag: 'h2', size: 'large', classes: 'tw:mt-2 tw:mb-2 tw:text-ink-muted', slots: { default: 'Machines that learn to read' } })}
          ${TextComponent.render({ tag: 'p', font: 'ui', size: 'mediumSmall', tone: 'hint', classes: 'tw:mb-5', slots: { default: 'By Lena Ortiz · 8 December 2026 · 6 min read' } })}
          <div class="tw:md:relative tw:mb-3.5">
            ${paragraph(html`${marked.render(html`${link('Attention is all you need')}${LinkMarkComponent.render({
              id: `${this.id}-mark`,
              pointed: this.pointing,
              expanded: open,
              values: { label: 'Send to reMarkable with YoLeo' },
              actions: { open: this.boundMethodToChildComponent('openCard') }
            })}`)} (PDF, 2.1 MB) threw out recurrence and kept only attention. Most of what changed came from these eleven pages, and they reward a pen in the margin.`)}
            ${open ? HeroDemoComponent.card.call(this) : nothing}
          </div>
          ${paragraph(html`A year later, ${link('pre-training deep bidirectional transformers')} showed what the idea could do when it read in both directions at once.`, 'tw:mb-3.5')}
          ${paragraph('Then came the question of size…')}
        </div>
        <div class="tw:w-60 tw:shrink-0 tw:pl-6 tw:border-l tw:border-line tw:max-md:hidden">
          ${TextComponent.render({ tag: 'p', font: 'ui', size: 'small', tone: 'hint', classes: 'tw:mb-2.5 tw:uppercase tw:tracking-wider', slots: { default: 'Papers in this essay' } })}
          ${[['Attention is all you need', '2.1 MB'], ['Pre-training deep bidirectional transformers', '780 KB'], ['Scaling laws for neural language models', '1.4 MB']].map(([title, size]) => html`
            <p class="tw:m-0 tw:mb-2.5">${link(title, 'medium')}<br>${TextComponent.render({ font: 'ui', size: 'small', tone: 'hint', slots: { default: `PDF · ${size}` } })}</p>`)}
          <div class="tw:mt-6 tw:p-3.5 tw:border tw:border-line">
            ${TextComponent.render({ tag: 'p', font: 'ui', size: 'mediumSmall', weight: 'semibold', tone: 'hint', slots: { default: 'The weekly letter' } })}
            ${TextComponent.render({ tag: 'p', font: 'ui', size: 'mediumSmall', tone: 'hint', slots: { default: 'One essay and three papers, every Sunday.' } })}
          </div>
        </div>
      </div>`
  }

  /**
   * The extension's card, under the first link from md and under the list
   * on phones.
   *
   * @this {import('../../src/lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static card () {
    return WidgetCardComponent.render({
      id: `${this.id}-card`,
      classes: { 'tw:w-[360px] tw:max-w-[calc(100vw-16px)]': false, 'tw:w-full tw:max-w-90 tw:mt-5 tw:md:mt-0 tw:md:absolute tw:md:top-8.5 tw:md:left-0 tw:z-20': true },
      values: { label: 'YoLeo', title: 'Send to reMarkable', menuLabel: 'More', closeLabel: 'Close' },
      slots: {
        menu: {
          slots: {
            groups: [
              { slots: { items: [{ slots: { default: 'Hide marks on this site' } }, { slots: { default: 'Hide marks everywhere' } }] } },
              { slots: { items: [{ slots: { default: 'Open YoLeo' } }] } }
            ]
          }
        },
        form: formFor(this, this.boundMethodToChildComponent('startDownload'))
      },
      actions: { close: this.boundMethodToChildComponent('closeCard') }
    })
  }

  /**
   * The reMarkable the document lands on, sliding in at the window's corner:
   * a slim body with its wider grip edge on the left, the pen clipped to the
   * right, and the paper on its e-ink page, already marked with the pen.
   *
   * @returns {import('lit-html').TemplateResult}
   */
  static tablet () {
    const line = width => html`<span class="tw:block tw:h-0.75 tw:bg-line ${width}"></span>`
    return html`
      <div class="tw:absolute tw:z-30 tw:flex tw:flex-col tw:items-end tw:gap-2 tw:right-3 tw:-bottom-9 tw:md:-right-6 tw:md:-bottom-12 ${ENTERS}">
        <div class="tw:relative tw:flex tw:box-border tw:w-34 tw:h-45 tw:py-1.5 tw:pr-1.5 tw:pl-4 tw:md:w-56 tw:md:h-74 tw:md:py-2.5 tw:md:pr-2.5 tw:md:pl-7 tw:scheme-light tw:bg-sunk tw:border tw:border-edge tw:shadow-hard">
          <span class="tw:absolute tw:top-1/2 tw:left-1.5 tw:md:left-2.5 tw:w-0.5 tw:h-8 tw:md:h-12 tw:-translate-y-1/2 tw:bg-edge"></span>
          <div class="tw:flex tw:flex-1 tw:flex-col tw:gap-1.5 tw:overflow-hidden tw:px-2.5 tw:py-3 tw:md:px-4 tw:md:py-5 tw:bg-page tw:border tw:border-line">
            ${TextComponent.render({ tag: 'p', size: 'small', weight: 'semibold', classes: 'tw:m-0', slots: { default: 'Attention Is All You Need' } })}
            ${line('tw:w-full')}${line('tw:w-full')}
            <svg class="tw:w-full tw:h-2 tw:text-ink tw:-mt-1" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
              <path d="M1 5 C 15 2, 30 7, 48 4 S 80 2, 92 5" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" vector-effect="non-scaling-stroke"/>
            </svg>
            ${line('tw:w-4/5')}${line('tw:w-full tw:mt-2')}${line('tw:w-2/3')}
          </div>
          <span class="tw:absolute tw:top-6 tw:-right-1.5 tw:md:top-10 tw:md:-right-2 tw:w-1.5 tw:h-24 tw:md:w-2 tw:md:h-40 tw:bg-ink-muted tw:border tw:border-edge"></span>
        </div>
        ${TextComponent.render({
          tag: 'p',
          font: 'ui',
          size: 'small',
          weight: 'semibold',
          tone: 'success',
          classes: 'tw:m-0 tw:flex tw:items-center tw:gap-1.5 tw:px-2 tw:py-1 tw:bg-page tw:border tw:border-edge',
          slots: { default: html`${IconComponent.render({ values: { name: 'tablet' } })}On your reMarkable` }
        })}
      </div>`
  }

  /** Answers `Downloads.Preview` from the script while the demo is on the page. */
  connect () {
    this.#calls = ScriptedCalls.replace(new Map([[PreviewManager, previewFromScript]]))
  }

  /** Gives `Downloads.Preview` its own call back, and stops a download that was starting. */
  disconnect () {
    clearTimeout(this.#timer)
    this.#calls.restore()
  }

  /** A rail step's button: goes to that step. */
  async goTo ({ currentTarget }) {
    const item = currentTarget.closest('li')
    this.#show([...item.parentElement.children].indexOf(item))
    await this.#readTheDocument()
  }

  /** The callout's button: the next step; on Download's, presses Download. */
  async next () {
    if (this.stepValue === DOWNLOAD) return this.startDownload()
    this.#show(this.stepValue + 1)
    await this.#readTheDocument()
  }

  /** The mark: opens the card, on the first step. */
  async openCard () {
    if (this.stepValue !== 0) return
    this.#show(OPEN_CARD)
    await this.#readTheDocument()
  }

  /** The pointer reaches the marked link (or its mark): the mark wakes, as on any web page. */
  pointAtLink () {
    this.pointingValue = true
  }

  /** The pointer leaves the marked link and its mark: the mark rests again. */
  leaveLink () {
    this.pointingValue = false
  }

  /** The card's Close: back to the page with its mark. */
  closeCard () {
    this.#show(0)
  }

  /**
   * The card's form was sent, or the callout pressed Download: the download
   * starts, and once started the document is on the reMarkable.
   */
  startDownload () {
    if (this.startingValue || !('name' in this.previewValue)) return
    this.startingValue = true
    this.#timer = setTimeout(() => this.#show(LAST_STEP), STARTING_TIME)
  }

  /**
   * Once the new step is drawn: when what had the focus went with the old
   * one (the card's Close, the callout's button that became a link), the
   * focus goes to the mark on the first step, as the card closing gives it
   * back, and to the callout's action on the others.
   */
  stepValueChanged () {
    if (!this.#hadFocus || this.element.contains(document.activeElement)) return
    const id = this.element.id
    const target = this.stepValue === 0 ? `#${id}-mark-button` : `#${id}-callout :is(a, button)`
    this.element.querySelector(target)?.focus()
  }

  /** @param {number} step */
  #show (step) {
    clearTimeout(this.#timer)
    this.#hadFocus = this.element.contains(document.activeElement)
    this.startingValue = false
    this.stepValue = step
  }

  /** The first time the card opens, it asks `Downloads.Preview` for the document, as the extension's does. */
  async #readTheDocument () {
    if (this.stepValue < OPEN_CARD || 'name' in this.previewValue) return
    this.#reading ??= PreviewManager.call(LINK)
    this.previewValue = (await this.#reading).toObject()
  }
}
