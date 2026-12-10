import { DeleteManager } from '../../managers/configurations/delete_manager.js'
import { ListManager } from '../../managers/configurations/list_manager.js'
import { SaveManager } from '../../managers/configurations/save_manager.js'
import { ListManager as FoldersListManager } from '../../managers/folders/list_manager.js'
import { BYTES_IN_A_MEGABYTE, DownloadConfiguration, SUPPORTED_FORMATS } from '../../models/download_configuration.js'
import { NoAccountError } from '../../models/errors.js'
import { BaseApi } from '../../../lib/remarkable_cloud/base_api/base_api.js'
import { RecordNotFoundError } from '../../../lib/storage/index.js'
import { BaseComponent, html, nothing, StimulusValueTypes } from '../../../lib/ui_framework/index.js'
import { BatchStatusComponent } from '../../../lib/ui_framework/components/batch_status_component.js'
import { BlankslateComponent } from '../../../lib/ui_framework/components/blankslate_component.js'
import { ConfirmationDialogComponent } from '../../../lib/ui_framework/components/confirmation_dialog_component.js'
import { CounterComponent } from '../../../lib/ui_framework/components/counter_component.js'
import { PickerFolder } from '../../../lib/ui_framework/components/folder_picker_component.js'
import { HeadingComponent } from '../../../lib/ui_framework/components/heading_component.js'
import { LinkComponent } from '../../../lib/ui_framework/components/link_component.js'
import { ListComponent } from '../../../lib/ui_framework/components/list_component.js'
import { ListCountBarComponent } from '../../../lib/ui_framework/components/list_count_bar_component.js'
import { SearchFilterBarComponent } from '../../../lib/ui_framework/components/search_filter_bar_component.js'
import { SelectionPanelComponent } from '../../../lib/ui_framework/components/selection_panel_component.js'
import StateLabel from '../../../lib/ui_framework/components/state_label.js'
import { ToastComponent } from '../../../lib/ui_framework/components/toast_component.js'
import { SectionComponent } from '../layout/section_component.js'
import { ConfigurationEditorComponent } from './configuration_editor_component.js'
import {
  BATCH_WORDS, BLANKSLATE_WORDS, CONFIRMATION_WORDS, EDIT_IT_INSTEAD, EDITOR_WORDS, FOLDERS_UNAVAILABLE, ROW_WORDS,
  SECTION_WORDS, SELECTION_WORDS, SITE_HAS_ONE, TOAST_WORDS, TOP_LEVEL_NAME
} from './configurations_words.js'
import SiteConfigurationRow from './site_configuration_row.js'

/** @typedef {import('../../../lib/ui_framework/component/render_arguments.js').ComponentRenderArguments} RenderArguments */

const PENDING = 'pending'
const LOADED = 'loaded'
const LOAD_FAILED = 'failed'

/** The `item` of the site being added: never a configuration's id, which the vault makes a UUID. */
const NEW_SITE = 'new-site'

/** The folder picker's top level, and the key its folders are kept under: `Folders.List`'s `null` parent. */
const TOP_LEVEL = 'top-level'
const TOP_LEVEL_PATH = '/'

/** The states of the cloud in which the folders can't be listed (UC45): the picker says so without asking. */
const CLOUD_UNREACHABLE = Object.freeze(['notConnected', 'noAccess'])

/** What the editor's fields take the focus by, after a refused save: its first field in error. */
const FIELD_SELECTORS = Object.freeze({
  site: editorId => `#${editorId}-site input`,
  folderPath: editorId => `#${editorId}-folder button`,
  sizeLimit: editorId => `#${editorId} input[inputmode="numeric"]`,
  acceptedFormats: editorId => `#${editorId} input[type="checkbox"]`
})

/** Room under the rows for the selection panel or BatchStatus, which float over the list's bottom. */
const ROOM_FOR_THE_PANEL = 'tw:pb-18'

/**
 * What the popup's, the side panel's and the Manager's Configurations
 * sections share (UC36–UC40): the list of the default and the site
 * configurations, the search, adding, editing and deleting a site, and
 * select mode with its batch delete. Each surface's section extends it,
 * says which surface it draws (`surface`) and lays its content out
 * (`contentFor`): where the open configuration's editor shows. It is not a
 * component of its own: the registry only takes `*_component.js` files.
 *
 * It reads and writes the configurations through the page managers
 * `Configurations.List`, `.Save` and `.Delete`, and lists the folders with
 * `Folders.List`, and renders from the `DownloadConfiguration` models:
 * the rows through SiteConfigurationRow, the editor through
 * `ConfigurationEditor.optionsFor`. Its state is in values: the
 * configurations as their `toObject()`, the open one (`item`) and its draft,
 * the folders listed, the search and the selection.
 *
 * Site names and folder paths are the user's: it logs none, and puts none in
 * an error (SE-5). See docs/design/pages.md, "The sections' contract".
 */
export class BaseConfigurationsSection extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // fills the frame's main, a flex column, so its Section's content scrolls
    this.classes('tw:flex-1 tw:flex tw:flex-col tw:min-h-0')

    // from the layout
    this.value('cloudState', StimulusValueTypes.String, { default: 'connected', in: ['connected', 'checking', 'notConnected', 'noAccess'] })
    // the configuration open in the section, `NEW_SITE` for a site being added
    this.value('item', StimulusValueTypes.String, { default: '' })

    // the section's own state
    this.value('phase', StimulusValueTypes.String, { default: PENDING, in: [PENDING, LOADED, LOAD_FAILED] })
    // every DownloadConfiguration's toObject(): the default first, then the sites by name
    this.value('configurations', StimulusValueTypes.Array, { default: [] })
    this.value('query', StimulusValueTypes.String, { default: '' })
    // the open configuration's toObject(), with the user's changes
    this.value('draft', StimulusValueTypes.Object, { default: {} })
    // what the user typed that the configuration can't hold yet: `site`, `sizeLimit` (ConfigurationEditor's draft)
    this.value('draftTexts', StimulusValueTypes.Object, { default: {} })
    // the rules the last save broke, `{ field, rule }` each
    this.value('errors', StimulusValueTypes.Array, { default: [] })
    this.value('saving', StimulusValueTypes.Boolean, { default: false })
    // the folders listed, `{ id, name, path, hasChildren }` each, by the id of the folder they are in
    this.value('folders', StimulusValueTypes.Object, { default: {} })
    this.value('foldersUnavailable', StimulusValueTypes.Boolean, { default: false })
    this.value('selecting', StimulusValueTypes.Boolean, { default: false })
    this.value('selectedIds', StimulusValueTypes.Array, { default: [] })
    // the open confirmation: deleting the open site, or the selected ones
    this.value('confirming', StimulusValueTypes.String, { default: '', in: ['', 'one', 'several'] })
    // the last batch, once done: `{ deleted: [site], notDeleted: [site] }`; empty for none
    this.value('batch', StimulusValueTypes.Object, { default: {} })
    this.value('toastMessage', StimulusValueTypes.String, { default: '' })
    this.value('toastVariant', StimulusValueTypes.String, { default: 'default', in: ['default', 'success', 'danger'] })
    // what the status region says: the count, as the search changes it
    this.value('status', StimulusValueTypes.String, { default: '' })

    // Escape leaves select mode
    this.actions({ escape: 'keydown' })
  }

  /** @returns {'popup' | 'sidePanel' | 'manager'} the surface it draws, as Section names it */
  static get surface () {
    throw new Error(`${this.name} must say which surface it draws`)
  }

  /**
   * The section's content under its header: the lists, and the open
   * configuration's editor where the surface shows it.
   *
   * @param {RenderArguments} view
   * @returns {import('lit-html').TemplateResult}
   */
  static contentFor (view) {
    throw new Error(`${this.name} must lay its content out`)
  }

  // --- The template -----------------------------------------------------------

  /**
   * The section's header and content, in a `Layout.Section` of its surface;
   * the layout draws the frame around it.
   *
   * @this {RenderArguments}
   * @returns {import('lit-html').TemplateResult}
   */
  static template () {
    const Owner = this.definition.owner
    return SectionComponent.render({
      surface: Owner.surface,
      slots: {
        header: BaseConfigurationsSection.headerFor(this),
        default: html`${Owner.contentFor(this)}${BaseConfigurationsSection.overlaysFor(this)}`
      }
    })
  }

  /**
   * "Configurations", with Add a site; in select mode, no buttons.
   *
   * @param {RenderArguments} view
   * @returns {object} SectionHeader options
   */
  static headerFor (view) {
    const addSite = {
      id: `${view.id}-add-site`,
      variant: 'invisible',
      slots: { default: SECTION_WORDS.addSite, leadingVisual: { values: { name: 'plus' } } },
      actions: { press: view.boundMethodToChildComponent('addSite') }
    }
    return {
      id: `${view.id}-header`,
      slots: { title: SECTION_WORDS.title, buttons: view.selecting || view.phase !== LOADED ? [] : [addSite] }
    }
  }

  /**
   * The Default section, then the Sites section; while listing, their
   * headings over loading rows; when listing failed, its Blankslate.
   *
   * @param {RenderArguments} view
   * @param {object} options
   * @param {boolean} options.opensInPlace whether a row holds the open configuration's editor: in the popup
   * @returns {import('lit-html').TemplateResult}
   */
  static listsFor (view, { opensInPlace }) {
    if (view.phase === LOAD_FAILED) {
      // no Sites heading above it: the section's title is its only one
      return BaseConfigurationsSection.blankslateFor({
        variant: 'danger',
        slots: {
          visual: { values: { name: 'alert' } },
          heading: BLANKSLATE_WORDS.failed.heading,
          primaryAction: { slots: { default: BLANKSLATE_WORDS.failed.action }, actions: { press: view.boundMethodToChildComponent('listConfigurations') } }
        }
      }, 'h2')
    }

    const configurations = BaseConfigurationsSection.configurationsOf(view)
    const rowFor = configuration => BaseConfigurationsSection.rowFor(view, configuration, { opensInPlace })
    const defaultSection = view.selecting
      ? nothing
      : BaseConfigurationsSection.sectionFor(view, 'default', SECTION_WORDS.defaultHeading, ListComponent.render({
        aria: { label: SECTION_WORDS.defaultHeading },
        values: { busy: view.phase === PENDING },
        slots: { items: configurations.filter(({ kind }) => kind === 'default').map(rowFor) }
      }))
    return html`${defaultSection}${BaseConfigurationsSection.sitesSectionFor(view, configurations, { opensInPlace })}`
  }

  /**
   * "Sites" and its count, the search, the count bar and the sites the
   * search leaves; a site being added first in the list when it opens in
   * place. With no site, or none the search leaves, its Blankslate.
   *
   * @param {RenderArguments} view
   * @param {DownloadConfiguration[]} configurations
   * @param {object} options
   * @param {boolean} options.opensInPlace
   * @returns {import('lit-html').TemplateResult}
   */
  static sitesSectionFor (view, configurations, { opensInPlace }) {
    const sites = configurations.filter(({ kind }) => kind === 'site')
    const shown = BaseConfigurationsSection.shownOf(sites, view.query)
    const loaded = view.phase === LOADED
    const adding = opensInPlace && view.item === NEW_SITE
    const rows = [
      ...(adding ? [BaseConfigurationsSection.newSiteRowFor(view)] : []),
      ...shown.map(site => BaseConfigurationsSection.rowFor(view, site, { opensInPlace }))
    ]
    const counter = loaded ? CounterComponent.render({ values: { count: sites.length, srText: SECTION_WORDS.sitesCounter(sites.length) } }) : nothing
    const search = loaded && sites.length > 0
      ? SearchFilterBarComponent.render({
        id: `${view.id}-search`,
        values: { searchLabel: SECTION_WORDS.searchLabel, query: view.query },
        actions: { search: view.boundMethodToChildComponent('searchChanged') }
      })
      : nothing

    return BaseConfigurationsSection.sectionFor(view, 'sites', SECTION_WORDS.sitesHeading, html`
      ${search}
      ${loaded && shown.length > 0 ? BaseConfigurationsSection.countBarFor(view, shown.length, sites.length) : nothing}
      ${loaded && rows.length === 0 ? BaseConfigurationsSection.noSitesFor(view, sites) : nothing}
      ${ListComponent.render({
        id: `${view.id}-sites-list`,
        attributes: { tabindex: '-1' },
        aria: { label: SECTION_WORDS.sitesHeading },
        selecting: view.selecting,
        values: { busy: view.phase === PENDING },
        slots: { items: rows }
      })}`, counter)
  }

  /**
   * A `<section>` named by its heading, over its content.
   *
   * @param {RenderArguments} view
   * @param {string} name `default` or `sites`, for its ids
   * @param {string} heading
   * @param {unknown} content
   * @param {unknown} [counter] the heading's count
   * @returns {import('lit-html').TemplateResult}
   */
  static sectionFor (view, name, heading, content, counter = nothing) {
    const headingId = `${view.id}-${name}-heading`
    const section = view.htmlTag('section', { aria: { labelledby: headingId }, classes: 'tw:flex tw:flex-col' })
    return section.render(html`
      <div class="tw:flex tw:items-center tw:gap-2 tw:px-8 tw:pt-5 tw:pb-2">
        ${HeadingComponent.render({ id: headingId, tag: 'h2', size: 'xsmall', slots: { default: heading } })}${counter}
      </div>
      ${content}`)
  }

  /**
   * How many sites the list shows, and Select, or Cancel while selecting.
   *
   * @param {RenderArguments} view
   * @param {number} shown
   * @param {number} total
   * @returns {import('lit-html').TemplateResult}
   */
  static countBarFor (view, shown, total) {
    return ListCountBarComponent.render({
      id: `${view.id}-sites-count`,
      selecting: view.selecting,
      values: { countLabel: SECTION_WORDS.sitesCount(shown, total), selectLabel: SELECTION_WORDS.select, cancelLabel: SELECTION_WORDS.cancel },
      actions: {
        select: view.boundMethodToChildComponent('startSelecting'),
        cancel: view.boundMethodToChildComponent('stopSelecting')
      }
    })
  }

  /**
   * No site yet (Cp15), with Add a site; or none the search leaves (Cp14).
   *
   * @param {RenderArguments} view
   * @param {DownloadConfiguration[]} sites
   * @returns {import('lit-html').TemplateResult}
   */
  static noSitesFor (view, sites) {
    if (sites.length === 0) {
      return BaseConfigurationsSection.blankslateFor({
        slots: {
          visual: { values: { name: 'globe' } },
          heading: BLANKSLATE_WORDS.noSites.heading,
          description: BLANKSLATE_WORDS.noSites.description,
          primaryAction: { slots: { default: BLANKSLATE_WORDS.noSites.action }, actions: { press: view.boundMethodToChildComponent('addSite') } }
        }
      })
    }
    return BaseConfigurationsSection.blankslateFor({
      slots: {
        visual: { values: { name: 'search' } },
        heading: BLANKSLATE_WORDS.noMatch.heading,
        primaryAction: { slots: { default: BLANKSLATE_WORDS.noMatch.action }, actions: { press: view.boundMethodToChildComponent('clearSearch') } }
      }
    })
  }

  /**
   * @param {object} options Blankslate options
   * @param {'h2' | 'h3'} [headingTag] its heading's level: under the Sites heading unless given
   * @returns {import('lit-html').TemplateResult} the Blankslate, with room around it
   */
  static blankslateFor (options, headingTag = 'h3') {
    return html`<div class="tw:px-8 tw:py-10">${BlankslateComponent.render({ ...options, values: { headingTag } })}</div>`
  }

  /**
   * A configuration's row: open in place with its editor, or `current` beside it.
   *
   * @param {RenderArguments} view
   * @param {DownloadConfiguration} configuration
   * @param {object} options
   * @param {boolean} options.opensInPlace
   * @returns {object} ListItem options
   */
  static rowFor (view, configuration, { opensInPlace }) {
    const open = configuration.id === view.item
    const site = configuration.kind === 'site'
    const options = SiteConfigurationRow.optionsFor(configuration, {
      id: BaseConfigurationsSection.rowIdOf(view, configuration.id),
      words: ROW_WORDS,
      open: view.boundMethodToChildComponent('toggleOpen'),
      opensInPlace,
      expanded: opensInPlace && open,
      editor: opensInPlace && open ? BaseConfigurationsSection.editorFor(view) : undefined,
      current: !opensInPlace && open,
      ...(site && {
        selectLabel: SELECTION_WORDS.selectSite(configuration.site),
        selected: view.selectedIds.includes(configuration.id),
        select: view.boundMethodToChildComponent('toggleSelection')
      })
    })
    return { ...options, data: { configurationId: configuration.id } }
  }

  /**
   * The row of the site being added, open in place with its editor (Cp04).
   *
   * @param {RenderArguments} view
   * @returns {object} ListItem options
   */
  static newSiteRowFor (view) {
    const options = SiteConfigurationRow.optionsFor(BaseConfigurationsSection.openOf(view), {
      id: BaseConfigurationsSection.rowIdOf(view, NEW_SITE),
      words: ROW_WORDS,
      open: view.boundMethodToChildComponent('toggleOpen'),
      opensInPlace: true,
      expanded: true,
      editor: BaseConfigurationsSection.editorFor(view)
    })
    return { ...options, data: { configurationId: NEW_SITE } }
  }

  /**
   * @param {{ id: string }} view the section's render arguments, or its element
   * @param {string} configurationId
   * @returns {string} the id of the configuration's row; its title is `<row id>-title`
   */
  static rowIdOf (view, configurationId) {
    return `${view.id}-configuration-${configurationId}`
  }

  /**
   * @param {{ id: string }} view the section's render arguments, or its element
   * @returns {string} the id of the open configuration's editor
   */
  static editorIdOf (view) {
    return `${view.id}-editor`
  }

  /**
   * The open configuration's editor, from its draft: the model drives the
   * fields and the refused save's errors their messages. The section adds
   * what each field reports, the folders it listed and Save's `loading`.
   *
   * @param {RenderArguments} view
   * @returns {object} ConfigurationEditor options
   */
  static editorFor (view) {
    const configuration = BaseConfigurationsSection.openOf(view)
    const words = { ...EDITOR_WORDS, errors: { ...EDITOR_WORDS.errors, siteIsUnique: BaseConfigurationsSection.siteIsUniqueFor(view, configuration) } }
    const options = ConfigurationEditorComponent.optionsFor(configuration, {
      words,
      draft: view.draftTexts,
      folders: BaseConfigurationsSection.foldersOf(view),
      errors: view.errors
    })
    const bound = method => view.boundMethodToChildComponent(method)
    const { site, folder, sizeLimit, sizeLimitInput, formats, submit, cancel } = options.slots
    const loading = !view.foldersUnavailable && !(TOP_LEVEL in view.folders)

    return {
      ...options,
      id: BaseConfigurationsSection.editorIdOf(view),
      actions: { save: bound('saveConfiguration') },
      slots: {
        ...options.slots,
        site: site && { ...site, slots: { ...site.slots, textInput: { ...site.slots.textInput, actions: { input: bound('siteTyped') } } } },
        folder: {
          ...folder,
          slots: {
            ...folder.slots,
            folderPicker: {
              ...folder.slots.folderPicker,
              loading,
              unavailable: view.foldersUnavailable,
              slots: { ...folder.slots.folderPicker.slots, unavailableMessage: view.foldersUnavailable ? FOLDERS_UNAVAILABLE : null },
              actions: { choose: bound('chooseFolder'), expand: bound('expandFolder') }
            }
          }
        },
        sizeLimit: { ...sizeLimit, actions: { change: bound('limitSize') } },
        sizeLimitInput: sizeLimitInput && { ...sizeLimitInput, actions: { input: bound('sizeTyped') } },
        formats: { ...formats, actions: { change: bound('formatsChanged') } },
        submit: { ...submit, loading: view.saving },
        cancel: { ...cancel, actions: { press: bound('stopEditing') } },
        delete: options.slots.delete && { ...options.slots.delete, actions: { press: bound('askToDeleteOpen') } }
      }
    }
  }

  /**
   * siteIsUnique's message (Cp05): the site has a configuration, with a link
   * that opens it (UC37).
   *
   * @param {RenderArguments} view
   * @param {DownloadConfiguration} configuration the open one
   * @returns {import('lit-html').TemplateResult}
   */
  static siteIsUniqueFor (view, configuration) {
    const link = LinkComponent.render({
      attributes: { href: '#' },
      slots: { default: EDIT_IT_INSTEAD },
      actions: { follow: view.boundMethodToChildComponent('editExisting') }
    })
    return html`${SITE_HAS_ONE(configuration.site)} ${link}`
  }

  /**
   * The folder picker's folders: the top level of the reMarkable, with the
   * folders listed so far in it.
   *
   * @param {RenderArguments} view
   * @returns {PickerFolder[]}
   */
  static foldersOf (view) {
    return [BaseConfigurationsSection.pickerFolderOf(view.folders, { id: TOP_LEVEL, name: TOP_LEVEL_NAME, path: TOP_LEVEL_PATH, hasChildren: true })]
  }

  /**
   * @param {Record<string, object[]>} listed the folders listed, by the id of the folder they are in
   * @param {{ id: string, name: string, path: string, hasChildren: boolean }} folder
   * @returns {PickerFolder} the folder, with its folders once they are listed
   */
  static pickerFolderOf (listed, { id, name, path, hasChildren }) {
    const children = listed[id]?.map(child => BaseConfigurationsSection.pickerFolderOf(listed, child)) ?? null
    return new PickerFolder({ id, name, path, children, hasChildren: children === null ? hasChildren : children.length > 0 })
  }

  /**
   * What floats over the content: the Toast, the confirmation to delete,
   * the selection panel or the last batch's status, and the status region.
   *
   * @param {RenderArguments} view
   * @returns {import('lit-html').TemplateResult}
   */
  static overlaysFor (view) {
    const configurations = BaseConfigurationsSection.configurationsOf(view)
    const siteOf = id => configurations.find(configuration => configuration.id === id)?.site ?? ''
    const confirmation = view.confirming === 'several'
      ? CONFIRMATION_WORDS.several(view.selectedIds.map(siteOf))
      : CONFIRMATION_WORDS.one(siteOf(view.item))
    const batchDone = 'deleted' in view.batch

    return html`
      ${batchDone || view.selecting ? html`<div class=${ROOM_FOR_THE_PANEL}></div>` : nothing}
      ${batchDone ? BaseConfigurationsSection.batchStatusFor(view) : BaseConfigurationsSection.selectionPanelFor(view, configurations)}
      ${ToastComponent.render({
        variant: view.toastVariant,
        values: { message: view.toastMessage, dismissLabel: TOAST_WORDS.dismiss },
        actions: { hide: view.boundMethodToChildComponent('clearToast') }
      })}
      ${ConfirmationDialogComponent.render({
        values: { open: view.confirming !== '' },
        slots: confirmation,
        actions: { confirm: view.boundMethodToChildComponent('confirm'), close: view.boundMethodToChildComponent('stopAsking') }
      })}
      ${view.htmlTag('span', { attributes: { role: 'status' }, classes: 'tw:sr-only' }).render(view.status)}`
  }

  /**
   * The selection panel, from the start of select mode: the sites shown,
   * how many are ticked, and Actions with Delete.
   *
   * @param {RenderArguments} view
   * @param {DownloadConfiguration[]} configurations
   * @returns {import('lit-html').TemplateResult}
   */
  static selectionPanelFor (view, configurations) {
    if (view.phase !== LOADED) return nothing
    const shown = BaseConfigurationsSection.shownOf(configurations.filter(({ kind }) => kind === 'site'), view.query)
    const deleteItem = {
      variant: 'danger',
      slots: { default: SELECTION_WORDS.delete, leadingVisual: { values: { name: 'trash' } } },
      actions: { select: view.boundMethodToChildComponent('askToDeleteSelected') }
    }
    return SelectionPanelComponent.render({
      id: `${view.id}-selection`,
      values: {
        selecting: view.selecting,
        count: view.selectedIds.length,
        total: shown.length,
        countLabel: SELECTION_WORDS.selected(view.selectedIds.length),
        label: SELECTION_WORDS.label,
        selectAllLabel: SELECTION_WORDS.selectAll,
        cancelLabel: SELECTION_WORDS.cancel,
        actionsLabel: SELECTION_WORDS.actions,
        actionsHint: SELECTION_WORDS.actionsHint,
        startLabel: SELECTION_WORDS.start,
        cancelledLabel: SELECTION_WORDS.cancelled,
        returnFocusId: `${view.id}-sites-count-button`
      },
      slots: { menu: { slots: { groups: [{ slots: { items: [deleteItem] } }] } } },
      actions: {
        selectAll: view.boundMethodToChildComponent('selectAll'),
        clear: view.boundMethodToChildComponent('clearSelection'),
        cancel: view.boundMethodToChildComponent('stopSelecting')
      }
    })
  }

  /**
   * The last batch, done (Cp20): how many were deleted, and a line for each
   * site that was not, with why (SH-5).
   *
   * @param {RenderArguments} view
   * @returns {import('lit-html').TemplateResult}
   */
  static batchStatusFor (view) {
    const { deleted, notDeleted } = view.batch
    const total = deleted.length + notDeleted.length
    return BatchStatusComponent.render({
      id: `${view.id}-batch`,
      done: true,
      values: { succeeded: deleted.length, failed: notDeleted.length, total, title: BATCH_WORDS.title(deleted.length, total), closeLabel: BATCH_WORDS.close },
      slots: {
        outcomes: [
          ...(deleted.length > 0
            ? [StateLabel.forOutcome('succeeded').descriptionWith({ word: BATCH_WORDS.deleted(deleted.length), facts: deleted.join(', ') })]
            : []),
          ...notDeleted.map(site => StateLabel.forOutcome('failed').descriptionWith({
            word: BATCH_WORDS.notDeleted,
            facts: BATCH_WORDS.alreadyDeleted(site)
          }))
        ]
      },
      actions: { dismiss: view.boundMethodToChildComponent('closeBatchStatus') }
    })
  }

  // --- The models -------------------------------------------------------------

  /**
   * @param {RenderArguments} view
   * @returns {DownloadConfiguration[]} the configurations, as the vault holds them: the default first, then the sites
   */
  static configurationsOf (view) {
    return view.configurations.map(configuration => DownloadConfiguration.fromRecord(configuration))
  }

  /**
   * @param {RenderArguments} view
   * @returns {DownloadConfiguration} the open configuration with the user's changes; a draft while it is a site
   *   being added
   */
  static openOf (view) {
    return view.item === NEW_SITE ? DownloadConfiguration.fromObject(view.draft) : DownloadConfiguration.fromRecord(view.draft)
  }

  /**
   * @param {DownloadConfiguration[]} sites
   * @param {string} query
   * @returns {DownloadConfiguration[]} the sites whose name holds the query, in any case
   */
  static shownOf (sites, query) {
    const words = query.trim().toLocaleLowerCase()
    return sites.filter(({ site }) => site.includes(words))
  }

  // --- Listing ----------------------------------------------------------------

  /** Whether the section is still on the page: what it started and finds later is dropped once it is not. */
  #connected = false
  /** @type {string | null} what takes the focus once the section renders again: a selector */
  #focusAfterRender = null

  /** How many times an editor was opened: a save tells the editor it started in from one opened since. */
  #openings = 0

  /** Lists the configurations. */
  connect () {
    this.#connected = true
    this.listConfigurations()
  }

  /** Ends what it started: replies that come later are ignored. */
  disconnect () {
    this.#connected = false
  }

  /** Lists the configurations: on connect, and from the failed state's Try again. */
  listConfigurations () {
    this.#run('listing the configurations', () => this.#list())
  }

  /** The loading rows, then the configurations, or the failed state. */
  async #list () {
    this.phaseValue = PENDING
    this.statusValue = SECTION_WORDS.loading
    let configurations
    try {
      configurations = await ListManager.call()
    } catch (error) {
      // the vault could not be read: the failed state says so, with Try again; the handler logs why
      if (!this.#connected) return
      this.phaseValue = LOAD_FAILED
      this.statusValue = BLANKSLATE_WORDS.failed.heading
      throw error
    }
    if (!this.#connected) return

    this.configurationsValue = configurations.map(configuration => configuration.toObject())
    this.phaseValue = LOADED
    this.#sayCount()
    if (this.itemValue !== '' && configurations.some(({ id }) => id === this.itemValue)) this.#open(this.itemValue)
  }

  // --- Opening and editing ----------------------------------------------------

  /** A row's title: opens its configuration, or closes it when it is open. */
  toggleOpen (event) {
    const { configurationId } = event.currentTarget.dataset
    if (configurationId === this.itemValue) this.stopEditing()
    else this.#open(configurationId)
  }

  /** Add a site (UC37): a new site's editor, with the default's folder. */
  addSite () {
    this.#open(NEW_SITE)
  }

  /** siteIsUnique's "Edit it instead" (UC37): that site's configuration instead. */
  editExisting (event) {
    event.preventDefault()
    const { site } = DownloadConfiguration.fromObject(this.draftValue)
    const existing = this.#configurations().find(configuration => configuration.kind === 'site' && configuration.site === site)
    if (existing) this.#open(existing.id)
  }

  /** Cancel, or the open row's title: the editor closes, and the focus goes back to its row. */
  stopEditing () {
    this.#focusAfterRender = this.itemValue === NEW_SITE ? `#${this.element.id}-add-site` : `#${this.#rowId(this.itemValue)}-title`
    this.#close()
  }

  /** The Site field changed: kept as typed. */
  siteTyped (event) {
    const { value } = event.target
    this.draftTextsValue = { ...this.draftTextsValue, site: value }
    this.draftValue = { ...this.draftValue, site: value }
  }

  /** The Size limit switch: a limit to type, or none. */
  limitSize (event) {
    const { sizeLimit, ...texts } = this.draftTextsValue
    if (event.detail.checked) {
      this.draftTextsValue = { ...texts, sizeLimit: '' }
      return
    }
    this.draftTextsValue = texts
    this.draftValue = { ...this.draftValue, sizeLimit: null }
  }

  /** The size limit's number field changed: kept as typed, in megabytes. */
  sizeTyped (event) {
    this.draftTextsValue = { ...this.draftTextsValue, sizeLimit: event.target.value }
  }

  /** A format was ticked or unticked; every one ticked is every supported format, `null`. */
  formatsChanged (event) {
    const { value, checked } = event.target
    const accepted = this.draftValue.acceptedFormats ?? SUPPORTED_FORMATS
    const formats = SUPPORTED_FORMATS.filter(format => format === value ? checked : accepted.includes(format))
    this.draftValue = { ...this.draftValue, acceptedFormats: formats.length === SUPPORTED_FORMATS.length ? null : formats }
  }

  /** The folder picker's choice. */
  chooseFolder ({ detail: { path } }) {
    this.draftValue = { ...this.draftValue, folderPath: path }
  }

  /** The folder picker opened a folder whose folders are not listed yet. */
  expandFolder ({ detail: { id } }) {
    this.#run('listing the folders', () => this.#listFolders(id))
  }

  /** Save (UC36–UC38): the draft, saved, or refused with its errors. */
  saveConfiguration () {
    if (this.savingValue) return
    const opening = this.#openings
    const values = this.#valuesToSave()
    this.savingValue = true
    // the last refusal's marks go: a refusal again then changes errors, which places the focus
    this.errorsValue = []
    this.#run('saving a configuration', () => this.#save(opening, values))
  }

  /**
   * @param {number} opening the opening of the editor that saves, as `#openings` counted it
   * @param {Record<string, unknown>} values
   */
  async #save (opening, values) {
    let saved
    try {
      saved = await SaveManager.call(values)
    } catch (error) {
      if (!this.#connected) return
      // another editor opened since has a Save of its own
      if (this.#isOpen(opening)) this.savingValue = false
      if (error instanceof RecordNotFoundError) {
        // deleted on another page since it was listed: the list is out of date, and listing it again reopens the
        // open editor from what the vault has
        if (this.#isOpen(opening)) this.#close()
        this.#say(TOAST_WORDS.outOfDate, 'danger')
        await this.#list()
        return
      }
      this.#say(TOAST_WORDS.saveFailed, 'danger')
      throw error
    }
    if (!this.#connected) return

    // the user may have closed the editor, or opened another, while it saved: what was saved still joins the list
    const stillOpen = this.#isOpen(opening)
    if (saved.errors.length > 0) {
      if (!stillOpen) return
      this.savingValue = false
      this.#focusAfterRender = this.#firstFieldInError(saved.errors)
      this.errorsValue = saved.errors.map(({ field, rule }) => ({ field, rule }))
      return
    }
    this.configurationsValue = this.#withSaved(saved)
    this.#sayCount()
    if (stillOpen) {
      this.#focusAfterRender = `#${this.#rowId(saved.id)}-title`
      this.#close()
    }
    this.#say(TOAST_WORDS.saved(saved.kind === 'site' ? saved.site : null), 'success')
  }

  // --- Deleting -----------------------------------------------------------------

  /** The editor's Delete (UC39): asks first. */
  askToDeleteOpen () {
    this.confirmingValue = 'one'
  }

  /** The selection panel's "Delete…" (UC40): asks first. */
  askToDeleteSelected () {
    this.confirmingValue = 'several'
  }

  /** The confirmation's Delete: the open site, or the selected ones. */
  confirm () {
    if (this.confirmingValue === 'several') {
      const ids = this.selectedIdsValue
      this.stopSelecting()
      this.#run('deleting site configurations', () => this.#deleteSeveral(ids))
      return
    }
    const id = this.itemValue
    this.#run('deleting a site configuration', () => this.#deleteOne(id))
  }

  /** The confirmation closed, whatever the answer. */
  stopAsking () {
    this.confirmingValue = ''
  }

  /** @param {string} id the open site's */
  async #deleteOne (id) {
    const site = this.#configurations().find(configuration => configuration.id === id).site
    const deleted = await this.#deleted([id])
    if (!deleted) return

    this.#focusAfterRender = `#${this.element.id}-sites-list`
    this.#close()
    if (deleted.length > 0) {
      this.configurationsValue = this.configurationsValue.filter(configuration => configuration.id !== id)
      this.#sayCount()
      this.#say(TOAST_WORDS.deleted(site), 'success')
      return
    }
    // deleted on another page since it was listed: the list is out of date
    this.#say(TOAST_WORDS.outOfDate, 'danger')
    await this.#list()
  }

  /** @param {string[]} ids the selected sites' */
  async #deleteSeveral (ids) {
    const configurations = this.#configurations()
    const siteOf = id => configurations.find(configuration => configuration.id === id).site
    const deleted = await this.#deleted(ids)
    if (!deleted) return

    // the default can't be selected, so a site that wasn't deleted was deleted elsewhere: it leaves the list too
    const deletedIds = deleted.map(({ id }) => id)
    this.configurationsValue = this.configurationsValue.filter(configuration => !ids.includes(configuration.id))
    this.#sayCount()
    this.#focusAfterRender = `#${this.element.id}-batch-box`
    this.batchValue = {
      deleted: deletedIds.map(siteOf),
      notDeleted: ids.filter(id => !deletedIds.includes(id)).map(siteOf)
    }
  }

  /**
   * @param {string[]} ids
   * @returns {Promise<DownloadConfiguration[] | null>} the configurations deleted; none for an id deleted elsewhere,
   *   and null when the section left meanwhile, or the deletion failed, which the Toast says
   */
  async #deleted (ids) {
    try {
      const deleted = await DeleteManager.call(ids)
      return this.#connected ? deleted : null
    } catch (error) {
      if (this.#connected) this.#say(TOAST_WORDS.deleteFailed, 'danger')
      throw error
    }
  }

  /** BatchStatus's Close: it goes, and the focus goes back to the list. */
  closeBatchStatus () {
    this.#focusAfterRender = `#${this.element.id}-sites-count-button`
    this.batchValue = {}
  }

  // --- Select mode --------------------------------------------------------------

  /** The count bar's Select: every site shows its checkbox, and the first one takes the focus. */
  startSelecting () {
    this.#close()
    this.batchValue = {}
    this.selectedIdsValue = []
    this.#focusAfterRender = `#${this.element.id}-sites-list input[type="checkbox"]`
    this.selectingValue = true
  }

  /** Cancel, in the count bar or the panel, Escape, or a batch starting: select mode ends. */
  stopSelecting () {
    this.selectedIdsValue = []
    this.selectingValue = false
  }

  /** A site's checkbox. */
  toggleSelection (event) {
    const { configurationId } = event.currentTarget.dataset
    const others = this.selectedIdsValue.filter(id => id !== configurationId)
    this.selectedIdsValue = event.detail.selected ? [...others, configurationId] : others
  }

  /** The panel's Select all: every site the search leaves. */
  selectAll () {
    this.selectedIdsValue = this.#shown().map(({ id }) => id)
  }

  /** The panel's Select all, unticked: nothing selected, still selecting. */
  clearSelection () {
    this.selectedIdsValue = []
  }

  /** Escape leaves select mode, unless a menu or the confirmation took it. */
  escape (event) {
    if (event.key !== 'Escape' || event.defaultPrevented || !this.selectingValue || this.confirmingValue !== '') return
    // the checkbox that had the focus goes: it goes back to Select, as after the count bar's Cancel
    this.#focusAfterRender = `#${this.element.id}-sites-count-button`
    this.stopSelecting()
  }

  // --- Search, the Toast and the layout -------------------------------------------

  /** The search field changed: the sites follow as the user types, and a site it hides is unticked. */
  searchChanged (event) {
    this.queryValue = event.target.value
    const shown = this.#shown().map(({ id }) => id)
    this.selectedIdsValue = this.selectedIdsValue.filter(id => shown.includes(id))
    this.#sayCount()
  }

  /** No match's Clear search: every site again, and the focus back in the search field. */
  clearSearch () {
    this.#focusAfterRender = `#${this.element.id}-search input`
    this.queryValue = ''
    this.#sayCount()
  }

  /** The Toast left: its message is forgotten. */
  clearToast () {
    this.toastMessageValue = ''
    this.toastVariantValue = 'default'
  }

  /** The layout's own `switchSection`: this section asks for none yet. */
  switchSection () {}

  // --- Rendering again ----------------------------------------------------------

  itemValueChanged () {
    this.#placeFocus()
  }

  errorsValueChanged () {
    this.#placeFocus()
  }

  configurationsValueChanged () {
    this.#placeFocus()
  }

  selectingValueChanged () {
    this.#placeFocus()
  }

  batchValueChanged () {
    this.#placeFocus()
  }

  queryValueChanged () {
    this.#placeFocus()
  }

  // --- Helpers ------------------------------------------------------------------

  /**
   * Opens a configuration's editor, or a new site's, and lists the folders.
   *
   * @param {string} id a configuration's, or `NEW_SITE`
   */
  #open (id) {
    const configurations = this.#configurations()
    const configuration = id === NEW_SITE
      ? new DownloadConfiguration({ kind: 'site', folderPath: configurations.find(({ kind }) => kind === 'default').folderPath })
      : configurations.find(each => each.id === id)
    const editorId = this.#editorId()
    this.draftValue = configuration.toObject()
    this.draftTextsValue = {}
    this.errorsValue = []
    this.foldersValue = {}
    this.foldersUnavailableValue = false
    this.savingValue = false
    this.#focusAfterRender = id === NEW_SITE ? FIELD_SELECTORS.site(editorId) : FIELD_SELECTORS.folderPath(editorId)
    this.#openings += 1
    this.itemValue = id
    this.#run('listing the folders', () => this.#listFolders(TOP_LEVEL))
  }

  /** The editor closes, with nothing kept. */
  #close () {
    this.itemValue = ''
    this.draftValue = {}
    this.draftTextsValue = {}
    this.errorsValue = []
    this.savingValue = false
  }

  /**
   * Lists the folders in a folder for the open editor's picker; while the
   * cloud can't be reached, the picker says so and keeps its folder.
   *
   * @param {string} id the folder's; `TOP_LEVEL` for the top level
   */
  async #listFolders (id) {
    if (CLOUD_UNREACHABLE.includes(this.cloudStateValue)) {
      this.foldersUnavailableValue = true
      return
    }
    const item = this.itemValue
    let folders
    try {
      folders = await FoldersListManager.call({ parentId: id === TOP_LEVEL ? null : id })
    } catch (error) {
      if (!this.#connected || this.itemValue !== item) return
      this.foldersUnavailableValue = true
      // no account, or a cloud that can't be reached: the picker's message says it; anything else is a fault
      if (error instanceof NoAccountError || error instanceof BaseApi.CloudError) return
      throw error
    }
    if (!this.#connected || this.itemValue !== item) return

    this.foldersValue = {
      ...this.foldersValue,
      [id]: folders.map(folder => ({ id: folder.id, name: folder.name, path: folder.path, hasChildren: folder.hasChildren }))
    }
  }

  /**
   * @returns {Record<string, unknown>} the draft's values, as Save takes them: the size typed in megabytes, in
   *   bytes; with the `id` of a configuration that exists, and none for a new site
   */
  #valuesToSave () {
    const { sizeLimit } = this.draftTextsValue
    const { id, ...values } = this.draftValue
    return {
      ...values,
      ...(id !== null && { id }),
      ...(sizeLimit !== undefined && { sizeLimit: Math.round(Number(sizeLimit) * BYTES_IN_A_MEGABYTE) })
    }
  }

  /**
   * @param {DownloadConfiguration} saved
   * @returns {object[]} the configurations with the saved one in its place, the sites by name
   */
  #withSaved (saved) {
    const [defaultConfiguration, ...sites] = this.#configurations()
      .map(configuration => configuration.id === saved.id ? saved : configuration)
    const added = sites.some(({ id }) => id === saved.id) || saved.kind === 'default' ? [] : [saved]
    const sorted = [...sites, ...added].toSorted((one, other) => one.site.localeCompare(other.site))
    return [defaultConfiguration, ...sorted].map(configuration => configuration.toObject())
  }

  /**
   * @param {Array<{ field: string | null }>} errors
   * @returns {string | null} the selector of the first field in error, in the editor's order
   */
  #firstFieldInError (errors) {
    const field = Object.keys(FIELD_SELECTORS).find(name => errors.some(error => error.field === name))
    return field ? FIELD_SELECTORS[field](this.#editorId()) : null
  }

  /** @returns {DownloadConfiguration[]} */
  #configurations () {
    return this.configurationsValue.map(configuration => DownloadConfiguration.fromRecord(configuration))
  }

  /** @returns {DownloadConfiguration[]} the sites the search leaves */
  #shown () {
    return BaseConfigurationsSection.shownOf(this.#configurations().filter(({ kind }) => kind === 'site'), this.queryValue)
  }

  /**
   * @param {number} opening
   * @returns {boolean} whether the editor of that opening is still open
   */
  #isOpen (opening) {
    return this.itemValue !== '' && this.#openings === opening
  }

  /** @param {string} configurationId */
  #rowId (configurationId) {
    return BaseConfigurationsSection.rowIdOf(this.element, configurationId)
  }

  /** @returns {string} the open configuration's editor's id */
  #editorId () {
    return BaseConfigurationsSection.editorIdOf(this.element)
  }

  /** Says how many sites the search leaves. */
  #sayCount () {
    const total = this.#configurations().filter(({ kind }) => kind === 'site').length
    this.statusValue = SECTION_WORDS.sitesCount(this.#shown().length, total)
  }

  /**
   * @param {string} message
   * @param {'success' | 'danger'} variant
   */
  #say (message, variant) {
    this.toastVariantValue = variant
    this.toastMessageValue = message
  }

  /**
   * Runs async work from an action, handing its error to Stimulus's error
   * handler rather than leaving it unhandled.
   *
   * @param {string} what the work, for the handler's message (no site nor folder in it: SE-5)
   * @param {() => Promise<void>} work
   */
  #run (what, work) {
    work().catch(error => this.application.handleError(error, `Failed ${what}`, {}))
  }

  /**
   * Focuses what an action asked for, now that the section has rendered
   * again: a row's title focuses its button. When it isn't there, the
   * section's title takes the focus, so it never drops to the page.
   */
  #placeFocus () {
    if (this.#focusAfterRender === null) return
    const target = this.element.querySelector(this.#focusAfterRender) ?? this.element.querySelector('h1')
    this.#focusAfterRender = null
    ;(target?.closest('button') ?? target)?.focus()
  }
}
