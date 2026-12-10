import { IDBFactory } from 'fake-indexeddb'
import { html } from 'lit-html'
import { appearances, column, example, section, showcase } from '../../../../.storybook/showcase.js'
import { DownloadConfiguration } from '../../models/download_configuration.js'
import { BaseModel } from '../../../lib/models/index.js'
import { Database } from '../../../lib/storage/index.js'
import { PickerFolder } from '../../../lib/ui_framework/components/folder_picker_component.js'
import { ListComponent } from '../../../lib/ui_framework/components/list_component.js'
import { ListCountBarComponent } from '../../../lib/ui_framework/components/list_count_bar_component.js'
import { SelectionPanelComponent } from '../../../lib/ui_framework/components/selection_panel_component.js'
import { ConfigurationEditorComponent } from './configuration_editor_component.js'
import SiteConfigurationRow from './site_configuration_row.js'

// No Playground: SiteConfigurationRow is not a component, only the options it gives a ListItem.
export default { title: 'Configurations/SiteConfigurationRow', parameters: { layout: 'fullscreen' } }

/**
 * One of the Configurations view's methods. The view is not on main yet (it comes after #281's application
 * context), so nothing runs them here: the rows only show what they would run.
 *
 * @param {string} method
 * @returns {import('../../../lib/ui_framework/component/render_arguments.js').BoundMethod} what the view's
 *   `boundMethodToChildComponent(method)` gives
 */
const press = method => ({ identifier: 'yo-configurations--configurations-view', method })

/** The words the view passes every row, in English until CU-1's translations. */
const WORDS = {
  defaultName: 'Default',
  newSite: 'New site',
  formats: { every: 'PDF and EPUB', pdf: 'PDF only', epub: 'EPUB only' },
  noLimit: 'No download size limit',
  megabytes: count => `${new Intl.NumberFormat('en').format(count)} MB`
}

/** The words the view passes the editor of an open row. */
const EDITOR_WORDS = {
  site: { label: 'Site', caption: 'Applies to links on this site and its subdomains.', placeholder: 'example.org' },
  folder: { label: 'Folder', hint: 'Only folders are listed, never your documents.', treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
  sizeLimit: { label: 'Size limit', noLimit: 'No limit', unit: 'MB', inputLabel: 'Limit in MB' },
  formats: { label: 'Formats', pdf: 'PDF', epub: 'EPUB' },
  buttons: { save: 'Save', cancel: 'Cancel', delete: 'Delete' }
}

/** @returns {PickerFolder[]} My files › Books, YoLeo › Papers, all listed, so nothing waits for a view */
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
      children: [new PickerFolder({ id: 'yoleo-papers', name: 'Papers', path: '/YoLeo/Papers', children: [] })]
    })
  ]
})]

/** Cp01's configurations, as the vault holds them: the default and four sites, with the ids it gave them. */
const CONFIGURATIONS = {
  default: DownloadConfiguration.fromRecord({ id: 'default', kind: 'default', folderPath: '/YoLeo' }),
  arxiv: DownloadConfiguration.fromRecord({ id: 'arxiv', kind: 'site', site: 'arxiv.org', folderPath: '/YoLeo/Papers', acceptedFormats: ['pdf'] }),
  gutenberg: DownloadConfiguration.fromRecord({ id: 'gutenberg', kind: 'site', site: 'gutenberg.org', folderPath: '/Books', acceptedFormats: ['epub'] }),
  neurips: DownloadConfiguration.fromRecord({
    id: 'neurips',
    kind: 'site',
    site: 'proceedings.neurips.cc',
    folderPath: '/YoLeo/Conferences/NeurIPS/Papers to read/2026',
    acceptedFormats: ['pdf'],
    sizeLimit: 20_000_000
  }),
  exampleCorp: DownloadConfiguration.fromRecord({ id: 'example-corp', kind: 'site', site: 'example-corp.com', folderPath: '/Work/Reports', sizeLimit: 50_000_000 })
}
const SITES = [CONFIGURATIONS.arxiv, CONFIGURATIONS.gutenberg, CONFIGURATIONS.neurips, CONFIGURATIONS.exampleCorp]

/** Cp21's long texts: a site name over two lines, and a folder path the row shortens in the middle. */
const LONG = [
  DownloadConfiguration.fromRecord({
    id: 'long-site',
    kind: 'site',
    site: 'research-papers.department-of-computer-science.example-university.edu',
    folderPath: '/YoLeo/University/Department of Computer Science/Research papers to read before the seminar',
    acceptedFormats: ['pdf'],
    sizeLimit: 1_250_000_000
  }),
  DownloadConfiguration.fromRecord({
    id: 'long-path',
    kind: 'site',
    site: 'jahresberichte.beispielunternehmen.de',
    folderPath: '/Arbeit/Berichte/Jahresabschlussberichtszusammenfassungsentwürfe/2026/Quartal 4',
    sizeLimit: 50_000_000
  })
]

/**
 * A configuration's row options, with what the view passes and the options on top. A site gets its checkbox's
 * name and the view's select method; the default never does.
 *
 * @param {string} prefix keeps ids apart when a story shows a list twice
 * @param {DownloadConfiguration} configuration
 * @param {object} [options] opensInPlace, expanded, current, selected
 * @returns {object} ListItem options
 */
const rowOf = (prefix, configuration, options = {}) => SiteConfigurationRow.optionsFor(configuration, {
  id: `${prefix}-${configuration.id}`,
  words: WORDS,
  open: press('toggleOpen'),
  ...(configuration.kind === 'site' && { selectLabel: `Select ${configuration.site}`, select: press('toggleSelection') }),
  ...options
})

/**
 * A row open in place, in the popup: its editor drawn from the configuration.
 *
 * @param {string} prefix
 * @param {DownloadConfiguration} configuration
 * @returns {object} ListItem options
 */
const openRowOf = (prefix, configuration) => rowOf(prefix, configuration, {
  opensInPlace: true,
  expanded: true,
  editor: ConfigurationEditorComponent.optionsFor(configuration, { words: EDITOR_WORDS, folders: folders() })
})

/**
 * The row of a site being added, open in place first in the Sites list (Cp04): not saved, so it has no checkbox
 * and its editor no Delete.
 *
 * @param {string} prefix
 * @returns {object} ListItem options
 */
const newSiteRowOf = (prefix) => {
  const configuration = DownloadConfiguration.fromObject({ kind: 'site', folderPath: '/YoLeo' })
  return SiteConfigurationRow.optionsFor(configuration, {
    id: `${prefix}-new-site`,
    words: WORDS,
    open: press('toggleOpen'),
    opensInPlace: true,
    expanded: true,
    editor: ConfigurationEditorComponent.optionsFor(configuration, { words: EDITOR_WORDS, folders: folders() })
  })
}

/**
 * Content at a surface's width, never wider than a narrow canvas. Width classes are passed written out in full, so
 * Tailwind generates them.
 *
 * @param {string} width a `tw:w-[…]` class
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const box = (width, content) => html`<div class="${width} tw:max-w-[calc(100vw-6rem)]">${content}</div>`

/**
 * Rows in a List named as the view names it, at a width.
 *
 * @param {string} label the list's name: "Default" or "Sites"
 * @param {object[]} items ListItem options
 * @param {string} [width] a `tw:w-[…]` class
 * @returns {import('lit-html').TemplateResult}
 */
const list = (label, items, width = 'tw:w-[424px]') => box(width, html`
  <div class="tw:border-t tw:border-line">${ListComponent.render({ aria: { label }, slots: { items } })}</div>`)

/**
 * The Default list, then the Sites list, as the view stacks them (Cp01).
 *
 * @param {string} prefix
 * @param {object} [options]
 * @param {string} [options.width] a `tw:w-[…]` class
 * @param {DownloadConfiguration | null} [options.current] the open configuration, beside the list
 * @returns {import('lit-html').TemplateResult}
 */
const lists = (prefix, { width = 'tw:w-[424px]', current = null } = {}) => column(
  list('Default', [rowOf(prefix, CONFIGURATIONS.default, { current: current === CONFIGURATIONS.default })], width),
  list('Sites', SITES.map(site => rowOf(prefix, site, { current: current === site })), width)
)

/**
 * Saves the default and arxiv.org in a vault of the story's own, in memory, so their editors are a saved
 * configuration's: arxiv.org's gets Delete, as in Cp03.
 *
 * @returns {Promise<{ saved: Record<string, DownloadConfiguration> }>}
 */
const savedConfigurations = async () => {
  // the vault every model uses in this Storybook tab from now on: a story that reads models sets its own
  BaseModel.useDatabase(await Database.open({ version: 1, stores: ['downloadConfigurations'], indexedDB: new IDBFactory() }))
  const saved = async (values) => {
    const configuration = new DownloadConfiguration(values)
    await configuration.save()
    return configuration
  }
  return {
    saved: {
      default: await saved({ kind: 'default', folderPath: '/YoLeo' }),
      arxiv: await saved({ kind: 'site', site: 'arxiv.org', folderPath: '/YoLeo/Papers', acceptedFormats: ['pdf'] })
    }
  }
}

// A form is a landmark named by its title, and axe wants every landmark's name to be unique on the page. A view
// shows one editor, so the names repeat only because these stories put several open rows side by side.
const SEVERAL_FORMS = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } }

export const Overview = {
  render: () => showcase(section({
    title: 'SiteConfigurationRow',
    description: 'One download configuration as a row of the Configurations view (Cp01): the kind\'s icon, the ' +
      'name, the folder, then the formats and the size limit, and a chevron. Not a component: it gives a ListItem ' +
      'its options, read from a DownloadConfiguration.'
  }, appearances(appearance => lists(`overview-${appearance}`))))
}

export const Kinds = {
  render: () => showcase(section({
    title: 'Kinds',
    description: 'The default shows the star and its name; a site shows the globe and its site. Every format reads ' +
      '"PDF and EPUB", one reads its own words, and the size limit reads "No download size limit" or megabytes.'
  }, appearances(appearance => column(
    example('Default · every format, no limit', list('Default', [rowOf(`kinds-${appearance}`, CONFIGURATIONS.default)])),
    example('Site · one format, no limit', list('Sites', [rowOf(`kinds-${appearance}`, CONFIGURATIONS.arxiv)])),
    example('Site · every format, 50 MB', list('Sites', [rowOf(`kinds-${appearance}`, CONFIGURATIONS.exampleCorp)]))
  ))))
}

export const OpenInPlace = {
  name: 'Open in place',
  parameters: SEVERAL_FORMS,
  loaders: [savedConfigurations],
  render: (_, { loaded: { saved } }) => showcase(section({
    title: 'Open in place',
    description: 'In the popup a row opens in place (Cp02, Cp03): expanded, with the ink bar and a chevron down, it ' +
      'drops its two lines and holds the editor, named by the row\'s title. Both are saved, so the site\'s editor ' +
      'ends with Delete. A site being added is named "New site" until it is saved, and has no Delete (Cp04).'
  }, appearances(appearance => column(
    example('The default (Cp02)', list('Default', [openRowOf(`in-place-${appearance}`, saved.default)])),
    example('A site (Cp03)', list('Sites', [
      openRowOf(`in-place-${appearance}`, saved.arxiv),
      ...SITES.slice(1).map(site => rowOf(`in-place-${appearance}`, site, { opensInPlace: true }))
    ])),
    example('A new site (Cp04)', list('Sites', [
      newSiteRowOf(`in-place-${appearance}`),
      ...SITES.map(site => rowOf(`in-place-${appearance}`, site, { opensInPlace: true }))
    ]))
  ))))
}

export const Selecting = {
  name: 'Select mode',
  render: () => showcase(section({
    title: 'Select mode',
    description: 'Cp16: only the sites, the default hidden. The count bar\'s Select reads Cancel; every row shows its ' +
      'checkbox, named "Select" and its site, and two are ticked, on the sunk fill. The selection panel floats under ' +
      'the rows, its Actions menu holding Delete.'
  }, appearances(appearance => {
    const prefix = `selecting-${appearance}`
    return box('tw:w-[424px]', html`
      <div class="tw:relative tw:border-t tw:border-line tw:pb-18">
        ${ListCountBarComponent.render({
          id: `${prefix}-count`,
          selecting: true,
          values: { countLabel: `${SITES.length} sites`, selectLabel: 'Select', cancelLabel: 'Cancel' }
        })}
        ${ListComponent.render({
          aria: { label: 'Sites' },
          selecting: true,
          slots: { items: SITES.map(site => rowOf(prefix, site, { selected: [CONFIGURATIONS.arxiv, CONFIGURATIONS.neurips].includes(site) })) }
        })}
        ${SelectionPanelComponent.render({
          id: `${prefix}-panel`,
          values: {
            selecting: true,
            count: 2,
            total: SITES.length,
            countLabel: '2 selected',
            label: 'Selection',
            selectAllLabel: 'Select all sites',
            cancelLabel: 'Cancel',
            actionsLabel: 'Actions',
            actionsHint: 'Tick at least one site',
            startLabel: 'Selecting sites.',
            cancelledLabel: 'Selection cancelled.',
            returnFocusId: `${prefix}-count-button`
          },
          slots: { menu: { slots: { groups: [{ slots: { items: [{ variant: 'danger', slots: { default: 'Delete…', leadingVisual: { values: { name: 'trash' } } } }] } }] } } }
        })}
      </div>`)
  })))
}

export const Current = {
  render: () => showcase(section({
    title: 'Current',
    description: 'The open row in the side panel or the Manager (Cm02): arxiv.org, whose editor shows beside the ' +
      'list, on the sunk fill with the ink bar. It keeps its two lines.'
  }, appearances(appearance => lists(`current-${appearance}`, { width: 'tw:w-[480px]', current: CONFIGURATIONS.arxiv }))))
}

export const LongTexts = {
  name: 'Long texts',
  render: () => showcase(section({
    title: 'Long texts',
    description: 'Cp21: a long site cuts after two lines and shows in full in its tooltip; a long folder path is ' +
      'shortened in the middle and still read whole; a large limit is grouped in the user\'s conventions.'
  }, example('Popup · 424px', list('Sites', LONG.map(site => rowOf('long', site))))))
}

export const Surfaces = {
  render: () => showcase(section({
    title: 'Surfaces',
    description: 'The same lists in the popup, the side panel\'s 344px list (Cs01) and the Manager\'s list column ' +
      '(Cm01): only the width changes.'
  }, column(
    example('Popup · 424px', lists('popup')),
    example('Side panel · 344px', lists('side-panel', { width: 'tw:w-[344px]' })),
    example('Manager list column · 480px', lists('manager', { width: 'tw:w-[480px]' }))
  )))
}
