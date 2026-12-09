import DownloadsSection from '../components/downloads/downloads_section_controller.js'

/**
 * The component that draws each section, keyed by the section (the
 * pages' address: see `SectionAddress`, src/app/pages/section_address.js).
 * Each section's ticket adds its line; a section without one shows its
 * header, with nothing under it. See docs/design/pages.md, "The section file".
 *
 * @example
 * import NoticesSection from '../components/notices/notices_section_controller.js'
 * export const SECTION_COMPONENTS = Object.freeze({ notices: NoticesSection })
 *
 * @type {Readonly<Record<string, typeof import('../lib/ui_framework/index.js').BaseComponent>>}
 */
export const SECTION_COMPONENTS = Object.freeze({
  downloads: DownloadsSection
  // new-download, documents, notices, configurations, profile, pairing: added by their tickets
})
