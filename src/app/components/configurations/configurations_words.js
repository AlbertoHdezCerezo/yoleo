/**
 * The words the Configurations sections show, on every surface, in English
 * until CU-1's translations. Site names are the user's: the sentences that
 * name one take it as an argument.
 */

/** Sizes in the user's conventions (CU-1): the browser's language. */
const NUMBERS = new Intl.NumberFormat()

/**
 * @param {number} count
 * @param {string} one the noun for one
 * @param {string} many the noun for several
 * @returns {string} "1 site", "4 sites"
 */
const counted = (count, one, many) => `${NUMBERS.format(count)} ${count === 1 ? one : many}`

/** The section's own words. */
export const SECTION_WORDS = Object.freeze({
  title: 'Configurations',
  addSite: 'Add a site',
  defaultHeading: 'Default',
  sitesHeading: 'Sites',
  searchLabel: 'Search sites',
  loading: 'Loading configurations',
  /** @type {(shown: number, total: number) => string} "4 sites", or "1 of 4 sites" while a search leaves out some */
  sitesCount: (shown, total) => shown === total ? counted(total, 'site', 'sites') : `${NUMBERS.format(shown)} of ${counted(total, 'site', 'sites')}`,
  /** @type {(count: number) => string} the Sites heading's counter, for screen readers */
  sitesCounter: count => counted(count, 'site', 'sites')
})

/** The section's other states, each a Blankslate. */
export const BLANKSLATE_WORDS = Object.freeze({
  failed: { heading: 'Couldn’t load the configurations', action: 'Try again' },
  noSites: {
    heading: 'No site configurations yet',
    description: 'Documents from every site go where the default says. Add a site to send its documents somewhere else.',
    action: 'Add a site'
  },
  noMatch: { heading: 'No sites match', action: 'Clear search' }
})

/** The words SiteConfigurationRow shows. */
export const ROW_WORDS = Object.freeze({
  defaultName: 'Default',
  newSite: 'New site',
  formats: Object.freeze({ every: 'PDF and EPUB', pdf: 'PDF only', epub: 'EPUB only' }),
  noLimit: 'No download size limit',
  megabytes: count => `${NUMBERS.format(count)} MB`
})

/** siteIsUnique's message, before its "Edit it instead" link. */
export const SITE_HAS_ONE = site => `${site} already has a configuration.`

/** "Edit it instead", in siteIsUnique's message: it opens that site's configuration (UC37). */
export const EDIT_IT_INSTEAD = 'Edit it instead'

/** Messages two rules share. */
const NOT_A_SITE = 'Enter a website, like example.org.'
const NO_FORMAT = 'Choose at least one format.'

/**
 * The words ConfigurationEditor shows, but siteIsUnique's, which the section builds with its link.
 *
 * @type {import('./configuration_editor_component.js').ConfigurationEditorWords}
 */
export const EDITOR_WORDS = Object.freeze({
  site: { label: 'Site', caption: 'Applies to links on this site and its subdomains.', placeholder: 'example.org' },
  folder: { label: 'Folder', hint: 'Only folders are listed, never your documents.', treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
  sizeLimit: { label: 'Size limit', noLimit: 'No limit', unit: 'MB', inputLabel: 'Limit in MB' },
  formats: { label: 'Formats', pdf: 'PDF', epub: 'EPUB' },
  buttons: { save: 'Save', cancel: 'Cancel', delete: 'Delete' },
  errors: {
    required: 'Choose a folder.',
    type: 'Enter a number.',
    siteIsAHostName: NOT_A_SITE,
    siteIsRequiredForSites: NOT_A_SITE,
    folderPathIsAbsolute: 'Choose a folder from the top of your reMarkable.',
    folderPathHasNoEmptyName: 'Every folder needs a name.',
    sizeLimitIsPositive: 'Enter a size above 0 MB.',
    acceptedFormatsAreSupported: NO_FORMAT,
    acceptedFormatsAreNotEmpty: NO_FORMAT
  }
})

/** The folder picker's words while the reMarkable cloud can't list the folders (Cp10). */
export const FOLDERS_UNAVAILABLE = 'Folders can’t be listed without the reMarkable cloud. Keep the current one, or try again when you’re connected.'

/** The name of the top level of the reMarkable, at the root of the folder picker. */
export const TOP_LEVEL_NAME = 'My files'

/** What the Toast says. */
export const TOAST_WORDS = Object.freeze({
  /** @type {(site: string | null) => string} the site's, or the default's (Cp11) */
  saved: site => site === null ? 'Saved. New downloads use it.' : `Saved. New downloads from ${site} use it.`,
  /** @type {(site: string) => string} */
  deleted: site => `Deleted. New downloads from ${site} use the default.`,
  saveFailed: 'Couldn’t save. Try again.',
  deleteFailed: 'Couldn’t delete. Try again.',
  outOfDate: 'That configuration was deleted elsewhere. The list is up to date again.',
  dismiss: 'Dismiss'
})

/** The ConfirmationDialog's words (Cp12, Cp19). */
export const CONFIRMATION_WORDS = Object.freeze({
  /** @type {(site: string) => object} ConfirmationDialog slots for one site */
  one: site => ({
    heading: `Delete the configuration for ${site}?`,
    subtitle: `New downloads from ${site} will use the default. This can’t be undone.`,
    cancelButton: 'Keep it',
    confirmButton: 'Delete'
  }),
  /** @type {(sites: string[]) => object} ConfirmationDialog slots for several sites */
  several: sites => ({
    heading: `Delete ${counted(sites.length, 'site configuration', 'site configurations')}?`,
    subtitle: `New downloads from ${sites.join(', ')} will use the default. This can’t be undone.`,
    cancelButton: 'Keep them',
    confirmButton: `Delete ${NUMBERS.format(sites.length)}`
  })
})

/** Select mode's words: the count bar's, the selection panel's and its Actions menu's. */
export const SELECTION_WORDS = Object.freeze({
  select: 'Select',
  cancel: 'Cancel',
  /** @type {(site: string) => string} a site's checkbox */
  selectSite: site => `Select ${site}`,
  /** @type {(count: number) => string} */
  selected: count => `${NUMBERS.format(count)} selected`,
  label: 'Selection',
  selectAll: 'Select all sites',
  actions: 'Actions',
  actionsHint: 'Tick at least one site',
  start: 'Selecting sites.',
  cancelled: 'Selection cancelled.',
  delete: 'Delete…'
})

/** BatchStatus's words once a batch of deletions is done (Cp20). */
export const BATCH_WORDS = Object.freeze({
  /** @type {(succeeded: number, total: number) => string} */
  title: (succeeded, total) => succeeded === total
    ? `Deleted ${counted(total, 'site configuration', 'site configurations')}.`
    : `Deleted ${NUMBERS.format(succeeded)} of ${counted(total, 'site configuration', 'site configurations')}.`,
  /** @type {(count: number) => string} the deleted ones' line */
  deleted: count => `${NUMBERS.format(count)} deleted`,
  notDeleted: 'Not deleted',
  /** @type {(site: string) => string} a site not deleted because another page had already deleted it */
  alreadyDeleted: site => `${site}: it was already deleted`,
  close: 'Close'
})
