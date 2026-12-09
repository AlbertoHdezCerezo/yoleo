import { contextOf } from '../../app/context/provided_context.js'
import { CloudStatusChanged, NOT_CONNECTED } from '../../app/events/cloud/cloud_status_changed.js'
import * as Managers from '../../app/managers/index.js'
import { MANAGER_SECTIONS, NEW_DOWNLOAD, RAIL_SECTIONS, SECTIONS, SectionAddress } from '../../app/pages/section_address.js'
import { BaseComponent, nothing, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import { BaseApi } from '../../lib/remarkable_cloud/base_api/base_api.js'
import ManagerPage from './manager_page_controller.js'
import PanelFrame from './panel_frame_controller.js'
import Section from './section_controller.js'

/**
 * Each section's name, and the rail's and the top bar's icon for those in
 * them (CU-1: the layout's words). Which sections there are, and their
 * order, is `SECTIONS`'.
 */
const SECTION_WORDS = Object.freeze({
  [NEW_DOWNLOAD]: { title: 'New download', icon: 'plus' },
  downloads: { title: 'Downloads', icon: 'list' },
  documents: { title: 'Documents', icon: 'file' },
  notices: { title: 'Notices', icon: 'bell' },
  configurations: { title: 'Configurations', icon: 'sliders' },
  profile: { title: 'Profile and preferences' },
  pairing: { title: 'Set up' }
})

/** The pages: the popup and the side panel get the NavRail, the Manager the TopBar. */
const SURFACES = Object.freeze({ popup: '', sidePanel: '', manager: '' })
const MANAGER = 'manager'
const POPUP = 'popup'

/** The layout's own state of the cloud while it waits for the check, besides the check's states. */
const CHECKING = 'checking'

/** The cloud status's words in each state: they name its button and show in its tooltip. */
const CLOUD_LABELS = Object.freeze({
  checking: 'Checking the reMarkable cloud…',
  connected: 'reMarkable cloud: connected',
  notConnected: 'reMarkable cloud: not connected',
  noAccess: 'reMarkable cloud: no access'
})

/** The rail's and the top bar's name, the product's own. */
const NAVIGATION_LABEL = 'YoLeo'
const PROFILE_LABEL = SECTION_WORDS.profile.title
const DISCLAIMER = 'Not an official reMarkable product'

/** Between a section's name and the product's in the Manager's tab title. */
const TITLE_SEPARATOR = ' · '

/**
 * The layout every page of YoLeo shows, the popup, the side panel and the
 * Manager alike: the page's frame, drawn once (PanelFrame with the NavRail,
 * or ManagerPage with the TopBar, and the footer), and inside it the
 * current section, which is the only part that changes when the user
 * switches sections.
 *
 * Each section is a component of its own, from the section file
 * (`sections`, src/page/sections.js), given the surface, the cloud's state
 * and the item to open, `currentItemId`; it draws a `Section` with its
 * header, pinned block, banner and content. A section with no component yet
 * shows a `Section` with its title and nothing in it.
 *
 * Where the page is, is its address (`SectionAddress`, the page's hash:
 * `#downloads`, `#documents/d12`). The rail's items and the top bar's tabs
 * are links to it, a section's `navigate` visits it, and the layout follows
 * every change of it, so the browser's Back works in the Manager. In the
 * popup and the side panel, the sections only the Manager shows open the
 * Manager there instead.
 *
 * When it connects it checks the cloud (UC45, PE-1: `checking` at once),
 * follows `CloudStatusChanged`, and, in the Manager, opens the set-up
 * wizard when there is no account (UC1).
 *
 * @example
 * // src/page/start_page.js
 * const address = SectionAddress.current()
 * render(Layout.AppLayout.render({
 *   surface: 'manager',
 *   values: { section: address.sectionShownOn('manager'), currentItemId: address.currentItemId, version },
 *   props: { sections: SECTION_COMPONENTS }
 * }), document.body)
 */
export default class AppLayout extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // no box of its own: the frame fills the page's body
    this.classes('tw:contents')
    this.variants('surface', SURFACES, { default: POPUP })

    this.value('section', StimulusValueTypes.String, { default: NEW_DOWNLOAD, in: SECTIONS })
    this.value('currentItemId', StimulusValueTypes.String, { default: '' })
    this.value('cloudState', StimulusValueTypes.String, { default: CHECKING, in: Object.keys(CLOUD_LABELS) })
    this.value('version', StimulusValueTypes.String, { default: '' })
    // the section file's map: a prop, so this module never imports the sections
    this.prop('sections')

    this.validates('versionMustBeGiven')
  }

  /**
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} the footer always shows the version
   */
  static versionMustBeGiven ({ version }) {
    return version !== ''
  }

  /**
   * The page's frame, with the current section inside it, around the
   * window's listener for changes of the page's address.
   *
   * @this {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const holder = this.htmlTag('div', {
      classes: 'tw:contents',
      stimulus: [this.stimulus.action('hashchange', 'showAddressedSection', { target: 'window' })]
    })
    const navigation = AppLayout.navigationOf(this)
    const footer = { values: { version: this.version }, slots: { default: DISCLAIMER } }
    const section = AppLayout.currentSectionOf(this)

    return holder.render(this.surface === MANAGER
      ? ManagerPage.render({ slots: { topBar: navigation, default: section, footer } })
      : PanelFrame.render({ surface: this.surface, slots: { rail: navigation, default: section, footer } }))
  }

  /**
   * The rail's or the top bar's options: the product's name, the avatar,
   * the sections with the current one, and the cloud's status. Their
   * actions are the layout's.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} layout
   * @returns {object} NavRail's or TopBar's options
   */
  static navigationOf (layout) {
    return {
      values: { label: NAVIGATION_LABEL, profileLabel: PROFILE_LABEL },
      actions: { openProfile: layout.boundMethodToChildComponent('openProfile') },
      slots: {
        avatar: { values: { name: '' } },
        [layout.surface === MANAGER ? 'tabs' : 'items']: RAIL_SECTIONS.map(section => ({
          values: { label: SECTION_WORDS[section].title, icon: SECTION_WORDS[section].icon },
          current: section === layout.section,
          attributes: { href: SectionAddress.of({ section }).hash }
        })),
        cloudStatus: {
          values: { state: layout.cloudState, label: CLOUD_LABELS[layout.cloudState] },
          actions: { check: layout.boundMethodToChildComponent('checkConnection') }
        }
      }
    }
  }

  /**
   * The current section's component; a section with none yet: a `Section`
   * titled with the section's name and nothing in it, so no words are
   * written that the section replaces later.
   *
   * @param {import('../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} layout
   * @returns {import('lit-html').TemplateResult}
   */
  static currentSectionOf (layout) {
    const Component = layout.sections[layout.section]
    if (Component === undefined) {
      return Section.render({ surface: layout.surface, slots: { header: { slots: { title: AppLayout.titleOf(layout.section) } }, default: nothing } })
    }

    return Component.render({
      surface: layout.surface,
      values: { cloudState: layout.cloudState, currentItemId: layout.currentItemId },
      actions: { navigate: layout.boundMethodToChildComponent('navigate') }
    })
  }

  /**
   * @param {string} section
   * @returns {string} its name, as the rail and its header say it
   */
  static titleOf (section) {
    return SECTION_WORDS[section].title
  }

  /** @type {import('../../app/context/provided_context.js').ApplicationContext} */
  #context
  /** @type {() => void} ends the subscription to `CloudStatusChanged` */
  #unsubscribe
  /** After a section's `navigate`, whose control is gone with it, the next section's title takes the focus. */
  #focusTitleAfterRender = false

  /** Checks the cloud and follows its changes; in the Manager, opens the wizard when there is no account. */
  connect () {
    this.#context = contextOf(this.element)
    this.#unsubscribe = CloudStatusChanged.subscribe(this.#context, (event) => { this.cloudStateValue = event.state })
    this.checkConnection()
    if (this.surfaceValue === MANAGER) this.#run('showing the set-up wizard', () => this.#setUpFirst())
  }

  disconnect () {
    this.#unsubscribe()
  }

  /** The cloud status's `check`, and the first check: `checking` at once, then what the cloud says (PE-1). */
  checkConnection () {
    this.cloudStateValue = CHECKING
    this.#run('checking the cloud', async () => {
      try {
        this.cloudStateValue = await Managers.Cloud.ConnectivityCheck.call()
      } catch (error) {
        // never left checking: to the user, a cloud that answers in a way YoLeo can't read is not reachable (SH-8)
        this.cloudStateValue = NOT_CONNECTED
        if (!(error instanceof BaseApi.CloudError)) throw error
      }
    })
  }

  /**
   * Every change of the page's address ends here, whatever made it: the
   * rail's links, a section's `navigate`, Back and Forward. It shows the
   * section the address names, with its item; an address naming a section
   * this page doesn't show, or the one already shown, changes nothing.
   */
  showAddressedSection () {
    const address = SectionAddress.current()
    if (!address.isShownOn(this.surfaceValue) || this.#isShowing(address)) {
      this.#focusTitleAfterRender = false
      return
    }

    this.sectionValue = address.section
    this.currentItemIdValue = address.currentItemId
  }

  /**
   * A section asks for another section, and an item in it. In the popup
   * and the side panel, a section only the Manager shows opens the Manager
   * there; the popup then closes, since the Manager is in front.
   *
   * @param {CustomEvent<{ section: string, currentItemId?: string }>} event
   */
  navigate ({ detail: { section, currentItemId = '' } }) {
    if (this.surfaceValue !== MANAGER && MANAGER_SECTIONS.includes(section)) {
      this.#run('opening the Manager', async () => {
        await Managers.Pages.OpenManager.call({ section, currentItemId })
        if (this.surfaceValue === POPUP) window.close()
      })
      return
    }

    this.#visit(SectionAddress.of({ section, currentItemId }), { focusTitle: true })
  }

  /** The avatar's button: the profile, in the Manager; the button stays, and so does the focus. */
  openProfile () {
    if (this.surfaceValue === MANAGER) this.#visit(SectionAddress.of({ section: 'profile' }), { focusTitle: false })
    else this.navigate({ detail: { section: 'profile' } })
  }

  /**
   * The section has rendered: in the Manager, the tab's title follows it,
   * so the tab and screen readers say where the user is.
   */
  sectionValueChanged () {
    if (this.surfaceValue === MANAGER) document.title = `${AppLayout.titleOf(this.sectionValue)}${TITLE_SEPARATOR}${NAVIGATION_LABEL}`
    this.#placeFocus()
  }

  /** The item has rendered: the same section, another item. */
  currentItemIdValueChanged () {
    this.#placeFocus()
  }

  /**
   * Visits the address; the layout shows it once the window says the
   * address changed (`showAddressedSection`).
   *
   * @param {SectionAddress} address
   * @param {{ focusTitle: boolean }} options
   */
  #visit (address, { focusTitle }) {
    if (this.#isShowing(address)) return

    this.#focusTitleAfterRender = focusTitle
    address.visit()
  }

  /**
   * @param {SectionAddress} address
   * @returns {boolean} whether the layout already shows its section and item
   */
  #isShowing (address) {
    return address.section === this.sectionValue && address.currentItemId === this.currentItemIdValue
  }

  #placeFocus () {
    if (this.#focusTitleAfterRender) this.element.querySelector('main h1')?.focus()
    this.#focusTitleAfterRender = false
  }

  /** With no account, the Manager opens on the set-up wizard (UC1). */
  async #setUpFirst () {
    if (await Managers.Profile.Show.call() !== null) return

    const wizard = SectionAddress.of({ section: 'pairing' })
    this.sectionValue = wizard.section
    this.currentItemIdValue = wizard.currentItemId
    wizard.replace()
  }

  /**
   * Runs async work from an action or a callback, handing its error to
   * Stimulus's error handler rather than leaving it unhandled.
   *
   * @param {string} what the work, for the handler's message
   * @param {() => Promise<void>} work
   */
  #run (what, work) {
    work().catch(error => this.context.handleError(error, `Failed ${what}`))
  }
}
