import { BYTES_IN_A_MEGABYTE, SUPPORTED_FORMATS } from '../../models/download_configuration.js'
import { ArgumentError, describe } from '../../../lib/ui_framework/errors.js'
import { ConfigurationEditorComponent } from './configuration_editor_component.js'

/** The key of `words.formats` for a configuration that accepts every supported format. */
const EVERY_FORMAT = 'every'

/** What each kind of configuration shows before its name. */
const KIND_ICONS = Object.freeze({ default: 'star', site: 'globe' })

/**
 * The words a row shows, translated by the view (CU-1).
 *
 * @typedef {object} SiteConfigurationRowWords
 * @property {string} defaultName the default configuration's name ("Default")
 * @property {string} [newSite] the name of a site's configuration not saved yet ("New site"), whatever its Site
 *   field holds so far
 * @property {{ every: string } & Record<string, string>} formats "PDF and EPUB" for every supported format, then
 *   each format's own words by its key ("PDF only" for `pdf`)
 * @property {string} noLimit the size limit's words when there is none
 * @property {(count: number) => string} megabytes a size limit in megabytes, in the user's conventions ("20 MB")
 */

/**
 * One download configuration, the default or a site's, as a row of the
 * Configurations view's lists, on every surface. Like DownloadRow, it is not
 * a component: a List's `items` slot takes only ListItem options, so this
 * class reads a DownloadConfiguration and gives those options, keeping in
 * one place what each kind shows and how a row opens.
 *
 * The row shows the kind's icon, the configuration's name (`words.defaultName`
 * for the default, the site for a site, `words.newSite` for a site not
 * saved yet, Cp04), its folder, then its formats and
 * size limit, with a chevron at the end. Its title is always a button, which
 * runs `open`. In the popup the row opens in place (`opensInPlace`): while
 * `expanded` it holds the ConfigurationEditor in its panel, named by the
 * row's title, and drops its two lines, which the editor shows. In the side
 * panel and the Manager the open row is `current` instead, and the editor
 * shows beside the list.
 *
 * It holds no data and makes no requests: every word and method comes from
 * the view. Site names and folder paths are the user's, so its errors never
 * name them (SE-5). ListItem's own rules still run when the List renders.
 *
 * The Sites list selects like every list (see "Select mode" in
 * `docs/design/components.md`); the default is never selected, since select
 * mode hides it (Cp16).
 *
 * @example
 * // the popup's Sites list, arxiv.org open in place (Cp03)
 * Ui.List.render({
 *   aria: { label: 'Sites' },
 *   selecting: this.selecting,
 *   slots: {
 *     items: this.sites.map(site => SiteConfigurationRow.optionsFor(site, {
 *       id: `configuration-${site.id}`,
 *       words,
 *       opensInPlace: true,
 *       expanded: site.id === this.openId,
 *       editor: site.id === this.openId ? this.editorOptionsFor(site) : undefined,
 *       selectLabel: `Select ${site.site}`,
 *       selected: this.selectedIds.includes(site.id),
 *       select: this.boundMethodToChildComponent('toggleSelection'),   // event.detail.selected
 *       open: this.boundMethodToChildComponent('toggleOpen')
 *     }))
 *   }
 * })
 *
 * @example
 * // the Manager's default, the open row (Cm02)
 * SiteConfigurationRow.optionsFor(defaultConfiguration, {
 *   id: 'configuration-default', words, current: true, open: this.boundMethodToChildComponent('showDetails')
 * })
 */
export default class SiteConfigurationRow {
  /**
   * The options of the configuration's ListItem, for a List's `items`.
   *
   * @param {import('../../models/download_configuration.js').DownloadConfiguration} configuration
   * @param {object} options
   * @param {string} options.id the row's id; its title is `${id}-title` and its panel `${id}-panel`
   * @param {SiteConfigurationRowWords} options.words
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').BoundMethod} options.open the view's
   *   method for the title, which opens the configuration
   * @param {boolean} [options.opensInPlace] whether the row opens in place, holding the editor: in the popup
   * @param {boolean} [options.expanded] whether the row is open in place
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').PassedRenderArguments} [options.editor]
   *   the ConfigurationEditor's options, while expanded
   * @param {boolean} [options.current] whether it is the open row, in the side panel or the Manager
   * @param {string} [options.selectLabel] a site's checkbox name
   * @param {boolean} [options.selected]
   * @param {import('../../../lib/ui_framework/component/render_arguments.js').BoundMethod} [options.select] the view's
   *   method for the checkbox, which reads `event.detail.selected`
   * @returns {import('../../../lib/ui_framework/component/render_arguments.js').PassedRenderArguments} ListItem options
   * @throws {ArgumentError} when the options break one of the row's rules
   */
  static optionsFor (configuration, {
    id, words, open, opensInPlace = false, expanded = false, editor, current = false, selectLabel, selected = false, select
  }) {
    const formats = SiteConfigurationRow.#formatsOf(configuration)
    SiteConfigurationRow.#validateExpandedOnlyInPlace({ opensInPlace, expanded })
    SiteConfigurationRow.#validateEditorIsGivenWhenExpanded({ expanded, editor })
    SiteConfigurationRow.#validateDefaultIsNeverSelected(configuration, { selectLabel, selected, select })
    SiteConfigurationRow.#validateWordsAreGiven(configuration, { words, formats, expanded })

    return {
      id,
      selected,
      current: current || expanded,
      values: {
        interactive: true,
        expandable: opensInPlace,
        expanded,
        ...(selectLabel !== undefined && { selectLabel })
      },
      slots: {
        default: SiteConfigurationRow.#nameOf(configuration, words),
        leadingVisual: { values: { name: KIND_ICONS[configuration.kind] } },
        descriptions: expanded
          ? []
          : [
              { path: true, slots: { icon: { values: { name: 'folder' } }, default: configuration.folderPath } },
              { slots: { icon: { values: { name: 'file' } }, default: `${words.formats[formats]} · ${SiteConfigurationRow.#sizeLimitIn(configuration, words)}` } }
            ],
        trailingVisual: { values: { name: expanded ? 'chevron-down' : 'chevron-right' } },
        ...(expanded && { panel: ConfigurationEditorComponent.render({ ...editor, aria: { ...editor.aria, labelledby: `${id}-title` } }) })
      },
      actions: { open, ...(select && { select }) }
    }
  }

  /**
   * @param {import('../../models/download_configuration.js').DownloadConfiguration} configuration
   * @param {SiteConfigurationRowWords} words
   * @returns {string} the row's title: "Default", the site, or "New site" until it is saved
   */
  static #nameOf (configuration, words) {
    if (configuration.kind === 'default') return words.defaultName
    return configuration.draft ? words.newSite : configuration.site
  }

  /**
   * @param {import('../../models/download_configuration.js').DownloadConfiguration} configuration
   * @returns {string} the key of `words.formats` for what the configuration accepts: `every`, or its one format
   */
  static #formatsOf ({ acceptedFormats }) {
    const accepted = acceptedFormats ?? SUPPORTED_FORMATS
    return SUPPORTED_FORMATS.every(format => accepted.includes(format)) ? EVERY_FORMAT : accepted[0]
  }

  /**
   * @param {import('../../models/download_configuration.js').DownloadConfiguration} configuration
   * @param {SiteConfigurationRowWords} words
   * @returns {string} the size limit in words: none, or in megabytes
   */
  static #sizeLimitIn ({ sizeLimit }, words) {
    return sizeLimit === null ? words.noLimit : words.megabytes(sizeLimit / BYTES_IN_A_MEGABYTE)
  }

  /** Only a row that opens in place can be open in place. */
  static #validateExpandedOnlyInPlace ({ opensInPlace, expanded }) {
    if (expanded && !opensInPlace) SiteConfigurationRow.#raise('expandedOnlyInPlace', 'only a row that opens in place is expanded')
  }

  /** A row open in place holds the editor. */
  static #validateEditorIsGivenWhenExpanded ({ expanded, editor }) {
    if (expanded && editor === undefined) SiteConfigurationRow.#raise('editorIsGivenWhenExpanded', 'an expanded row needs its editor')
  }

  /** Select mode hides the default (Cp16): it has no checkbox to name, tick or report. */
  static #validateDefaultIsNeverSelected ({ kind }, { selectLabel, selected, select }) {
    if (kind === 'default' && (selectLabel !== undefined || selected || select !== undefined)) {
      SiteConfigurationRow.#raise('defaultIsNeverSelected', 'the default configuration is never selected')
    }
  }

  /**
   * Every word the configuration's row shows comes from the view (CU-1). An expanded row draws no formats or size
   * limit, so it needs none: what it holds may be a refused draft, such as one with no format.
   */
  static #validateWordsAreGiven ({ kind, sizeLimit, draft }, { words, formats, expanded }) {
    const needed = [
      ...(kind === 'default' ? [['defaultName', words.defaultName]] : []),
      ...(kind !== 'default' && draft ? [['newSite', words.newSite]] : []),
      ...(expanded
        ? []
        : [
            [`formats.${formats}`, words.formats?.[formats]],
            sizeLimit === null ? ['noLimit', words.noLimit] : ['megabytes', words.megabytes]
          ])
    ]
    const missing = needed.find(([, word]) => word === undefined)
    if (missing !== undefined) {
      SiteConfigurationRow.#raise('wordsAreGiven', `no words for ${describe(missing[0])}`, { word: missing[0] })
    }
  }

  /**
   * @param {string} rule the broken rule's name
   * @param {string} message
   * @param {Record<string, unknown>} [details] what broke it
   * @throws {ArgumentError}
   */
  static #raise (rule, message, details = {}) {
    throw new ArgumentError({ message: `SiteConfigurationRow: ${message}`, rule, ...details })
  }
}
