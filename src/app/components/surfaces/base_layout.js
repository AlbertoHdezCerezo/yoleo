import { contextOf } from '../../context/provided_context.js'
import { CloudStatusChanged, NOT_CONNECTED } from '../../events/cloud/cloud_status_changed.js'
import { ConnectivityCheckManager } from '../../managers/cloud/connectivity_check_manager.js'
import { ManagerTab } from '../../../lib/browser/index.js'
import { BaseComponent, html, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { BaseApi } from '../../../lib/remarkable_cloud/base_api/base_api.js'
import { DEFAULT_LANGUAGE, I18n, LANGUAGES } from '../../../lib/i18n/index.js'
import { SectionComponent } from '../layout/section_component.js'
import translations from './base_layout.yml.js'

/** The section every page opens on, unless told otherwise. */
export const NEW_DOWNLOAD = 'new-download'

/** The sections the rail and the top bar lead to, in their order. */
export const RAIL_SECTIONS = Object.freeze([NEW_DOWNLOAD, 'downloads', 'documents', 'notices', 'configurations'])

/** The rail's and the top bar's icon for each of their sections. Their names are in base_layout.yml. */
const SECTION_ICONS = Object.freeze({
  [NEW_DOWNLOAD]: 'plus',
  downloads: 'list',
  documents: 'file',
  notices: 'bell',
  configurations: 'sliders'
})

/** The layout's own state of the cloud while it waits for the check, besides the check's states. */
const CHECKING = 'checking'

/** The cloud's states; each one's words are in base_layout.yml. */
const CLOUD_STATES = Object.freeze([CHECKING, 'connected', 'notConnected', 'noAccess'])

/** The rail's and the top bar's name, the product's own: never translated. */
export const NAVIGATION_LABEL = 'YoLeo'

/**
 * What the popup's, the side panel's and the Manager's layouts share: the
 * page's frame, drawn once, with the current section inside it, the only
 * part that changes when the user switches sections. Each surface's layout
 * extends it, and says which sections it shows (`sections`), which
 * component draws each (`sectionComponents`) and the frame around them
 * (`frame`). It is not a component of its own: the registry only takes
 * `*_component.js` files.
 *
 * A section is given the surface, the cloud's state and the item to open,
 * and the layout's `switchSection` as its `switchSection` action. A section
 * with no component yet shows a `Section` with its title and nothing in it.
 *
 * Switching sections (`switchSection`) sets the layout's values: there is
 * no address to follow, and no Back. A section this surface doesn't show
 * opens the Manager there (`ManagerTab`). After a switch asked from inside
 * a section, whose control is gone with it, the new section's title takes
 * the focus; a switch from the rail keeps it on the rail.
 *
 * When it connects it checks the cloud (UC45, PE-1: `checking` at once),
 * and follows `CloudStatusChanged`.
 *
 * Its words are in base_layout.yml, which every surface's layout reads. It
 * follows the page's language (`I18n`) with its `language` value: a change
 * renders the whole page again, in place, in the new language (PR-1), and
 * sets the document's `lang`.
 *
 * See docs/design/pages.md.
 */
export class BaseLayout extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // no box of its own: the frame fills the page's body
    this.classes('tw:contents')

    this.value('section', StimulusValueTypes.String, { default: NEW_DOWNLOAD })
    this.value('item', StimulusValueTypes.String, { default: '' })
    this.value('cloudState', StimulusValueTypes.String, { default: CHECKING, in: CLOUD_STATES })
    this.value('version', StimulusValueTypes.String, { default: '' })
    this.value('language', StimulusValueTypes.String, { default: DEFAULT_LANGUAGE, in: LANGUAGES })

    this.translations(translations)

    this.validates('versionMustBeGiven', 'sectionMustBeShownHere')
  }

  /** @returns {string} the surface it draws, as Section and the footer name it */
  static get surface () {
    throw new Error(`${this.name} must say which surface it draws`)
  }

  /** @returns {ReadonlyArray<string>} the sections this surface shows */
  static get sections () {
    return RAIL_SECTIONS
  }

  /** @returns {Readonly<Record<string, typeof BaseComponent>>} the component that draws each section; each section's ticket adds its own */
  static get sectionComponents () {
    return {}
  }

  /**
   * @param {string} section
   * @returns {string} its name, as the rail and its header say it
   */
  static titleOf (section) {
    return BaseLayout.t(`sections.${section}`)
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} the footer always shows the version
   */
  static versionMustBeGiven ({ version }) {
    return version !== ''
  }

  /**
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} renderArguments
   * @returns {boolean} the section is one this surface shows
   */
  static sectionMustBeShownHere ({ definition, section }) {
    return definition.owner.sections.includes(section)
  }

  /**
   * The page's frame, with the current section inside it.
   *
   * @this {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const Layout = this.definition.owner
    return Layout.frame(this, {
      sections: Layout.navigationItemsOf(this),
      section: Layout.currentSectionOf(this),
      footer: { values: { version: this.version }, slots: { default: this.t('disclaimer') } }
    })
  }

  /**
   * What the surface draws around the section: the rail or the top bar, the
   * section, and the footer.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} layout
   * @param {object} parts
   * @param {object[]} parts.sections the rail's items or the top bar's tabs
   * @param {import('lit-html').TemplateResult} parts.section the current section
   * @param {object} parts.footer AppFooter's options
   * @returns {import('lit-html').TemplateResult}
   */
  static frame (layout, parts) {
    throw new Error(`${this.name} must draw its frame`)
  }

  /**
   * The navigation's options, the rail's or the top bar's: the product's
   * name, the avatar and the cloud's status. Their actions are the layout's.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} layout
   * @param {object[]} sections the rail's items or the top bar's tabs
   * @param {'items' | 'tabs'} slot where they go
   * @returns {object} NavRail's or TopBar's options
   */
  static navigationOf (layout, sections, slot) {
    return {
      values: { label: NAVIGATION_LABEL, profileLabel: BaseLayout.titleOf('profile') },
      actions: { openProfile: layout.boundMethodToChildComponent('openProfile') },
      slots: {
        avatar: { values: { name: '' } },
        [slot]: sections,
        cloudStatus: {
          values: { state: layout.cloudState, label: layout.t(`cloud.${layout.cloudState}`) },
          actions: { check: layout.boundMethodToChildComponent('checkConnection') }
        }
      }
    }
  }

  /**
   * The rail's items or the top bar's tabs: a button per section, which
   * switches to it with the section as its action's param.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} layout
   * @returns {object[]}
   */
  static navigationItemsOf (layout) {
    return RAIL_SECTIONS.map(section => ({
      tag: 'button',
      values: { label: BaseLayout.titleOf(section), icon: SECTION_ICONS[section] },
      current: section === layout.section,
      // the button's Stimulus param for the layout's action (`params.section`): render() takes no params for a parent's action
      data: { [`${layout.identifier}-section-param`]: section },
      actions: { press: layout.boundMethodToChildComponent('switchSection') }
    }))
  }

  /**
   * The current section's component; a section with none yet: a `Section`
   * titled with the section's name and nothing in it, so no words are
   * written that the section replaces later.
   *
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} layout
   * @returns {import('lit-html').TemplateResult}
   */
  static currentSectionOf (layout) {
    const Layout = layout.definition.owner
    const Component = Layout.sectionComponents[layout.section]
    if (Component === undefined) {
      return SectionComponent.render({ surface: Layout.surface, slots: { header: { slots: { title: BaseLayout.titleOf(layout.section) } }, default: html`` } })
    }

    return Component.render({
      values: { cloudState: layout.cloudState, item: layout.item },
      actions: { switchSection: layout.boundMethodToChildComponent('switchSection') }
    })
  }

  /** @type {() => void} ends the subscription to `CloudStatusChanged` */
  #unsubscribe
  /** @type {() => void} ends the subscription to the page's language */
  #unsubscribeFromLanguage
  /** After a switch asked from inside a section, whose control is gone with it, the next section's title takes the focus. */
  #focusTitleAfterRender = false

  /** Follows the page's language, checks the cloud and follows its changes. */
  connect () {
    this.languageValue = I18n.language
    this.#unsubscribeFromLanguage = I18n.subscribe(language => { this.languageValue = language })
    this.#unsubscribe = CloudStatusChanged.subscribe(contextOf(this.element), (event) => { this.cloudStateValue = event.state })
    this.checkConnection()
  }

  disconnect () {
    this.#unsubscribeFromLanguage()
    this.#unsubscribe()
  }

  /**
   * The page has rendered in the language: the document says it, for screen readers.
   *
   * @param {string} language
   */
  languageValueChanged (language) {
    this.element.ownerDocument.documentElement.lang = language
  }

  /** The cloud status's `check`, and the first check: `checking` at once, then what the cloud says (PE-1). */
  checkConnection () {
    this.cloudStateValue = CHECKING
    this.run('checking the cloud', async () => {
      try {
        this.cloudStateValue = await ConnectivityCheckManager.call()
      } catch (error) {
        // never left checking: to the user, a cloud that answers in a way YoLeo can't read is not reachable (SH-8)
        this.cloudStateValue = NOT_CONNECTED
        if (!(error instanceof BaseApi.CloudError)) throw error
      }
    })
  }

  /**
   * Shows a section, and an item in it. A rail item gives the section as its
   * param (`params.section`), and keeps the focus; a section gives it as its
   * `switchSection` event's detail (`detail.section`, `detail.item`), and the
   * new section's title takes the focus. A section this surface doesn't show
   * opens the Manager there.
   *
   * @param {{ params?: { section?: string }, detail?: { section?: string, item?: string } }} event
   */
  switchSection ({ params = {}, detail }) {
    const fromSection = detail?.section !== undefined
    const section = fromSection ? detail.section : params.section
    const item = (fromSection && detail.item) || ''

    if (!this.constructor.sections.includes(section)) {
      this.run('opening the Manager', () => this.openInManager({ section, item }))
      return
    }
    if (section === this.sectionValue && item === this.itemValue) return

    this.#focusTitleAfterRender = fromSection
    this.itemValue = item
    this.sectionValue = section
  }

  /** The avatar's button: the profile, which only the Manager shows; the focus stays on the avatar. */
  openProfile () {
    this.switchSection({ params: { section: 'profile' } })
  }

  /**
   * A section only the Manager shows: the Manager opens there.
   *
   * @param {{ section: string, item: string }} where
   * @returns {Promise<void>}
   */
  async openInManager ({ section, item }) {
    await ManagerTab.open({ section, item: item === '' ? null : item })
  }

  /** The section has rendered. */
  sectionValueChanged () {
    this.#placeFocus()
  }

  /** The item has rendered: the same section, another item. */
  itemValueChanged () {
    this.#placeFocus()
  }

  /**
   * Runs async work from an action or a callback, handing its error to
   * Stimulus's error handler rather than leaving it unhandled.
   *
   * @param {string} what the work, for the handler's message
   * @param {() => Promise<void>} work
   */
  run (what, work) {
    work().catch(error => this.application.handleError(error, `Failed ${what}`, {}))
  }

  #placeFocus () {
    if (this.#focusTitleAfterRender) this.element.querySelector('main h1')?.focus()
    this.#focusTitleAfterRender = false
  }
}
