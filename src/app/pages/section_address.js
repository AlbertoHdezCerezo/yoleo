/** The section a page opens on when its address names none it shows. */
export const NEW_DOWNLOAD = 'new-download'

/** The sections in the rail and the top bar, in their order. */
export const RAIL_SECTIONS = Object.freeze([NEW_DOWNLOAD, 'downloads', 'documents', 'notices', 'configurations'])

/** The sections only the Manager shows: the profile, behind the avatar, and the set-up wizard. */
export const MANAGER_SECTIONS = Object.freeze(['profile', 'pairing'])

/** Every section. */
export const SECTIONS = Object.freeze([...RAIL_SECTIONS, ...MANAGER_SECTIONS])

const MANAGER = 'manager'
const SEPARATOR = '/'

/**
 * Where a page of YoLeo is: the section it shows, and the item open in it.
 * It is the page's hash, `#documents/d12`, so the rail's links, Back and
 * Forward, and the Manager opened from another page all reach a section
 * the same way. See docs/design/pages.md, "Switching sections".
 *
 * @example
 * const address = SectionAddress.current()        // at #documents/d12
 * address.section                                 // 'documents'
 * address.currentItemId                           // 'd12'
 *
 * SectionAddress.of({ section: 'notices' }).visit() // the page goes to #notices
 */
export class SectionAddress {
  /** @returns {SectionAddress} the address the page is at */
  static current () {
    return new SectionAddress(window.location.hash)
  }

  /**
   * @param {object} options
   * @param {string} options.section
   * @param {string} [options.currentItemId] the item to open in it; none by default
   * @returns {SectionAddress} the address of the section, and of the item in it
   */
  static of ({ section, currentItemId = '' }) {
    return new SectionAddress(`#${[section, currentItemId].filter(part => part !== '').join(SEPARATOR)}`)
  }

  #hash

  /** @param {string} hash a page's hash, `#documents/d12`, or empty */
  constructor (hash) {
    this.#hash = hash
  }

  /** @returns {string} the page's hash for this address */
  get hash () {
    return this.#hash
  }

  /** @returns {string} `documents` at `#documents/d12`; New download at an empty hash */
  get section () {
    return this.#parts[0] || NEW_DOWNLOAD
  }

  /** @returns {string} `d12` at `#documents/d12`; empty when no item is open */
  get currentItemId () {
    return this.#parts.slice(1).join(SEPARATOR)
  }

  /**
   * @param {string} surface the page: `popup`, `sidePanel` or `manager`
   * @returns {boolean} whether the page shows the section: the profile and the wizard show only in the Manager
   */
  isShownOn (surface) {
    return surface === MANAGER ? SECTIONS.includes(this.section) : RAIL_SECTIONS.includes(this.section)
  }

  /**
   * @param {string} surface the page
   * @returns {string} the section the page opens on at this address: New download for one it doesn't show
   */
  sectionShownOn (surface) {
    return this.isShownOn(surface) ? this.section : NEW_DOWNLOAD
  }

  /** Takes the page to this address, as a new step in its history; the page's layout follows it. */
  visit () {
    window.location.hash = this.#hash
  }

  /** Takes the page to this address in place of where it is, so Back doesn't return there. */
  replace () {
    window.history.replaceState(null, '', this.#hash)
  }

  get #parts () {
    return this.#hash.replace(/^#/, '').split(SEPARATOR)
  }
}
