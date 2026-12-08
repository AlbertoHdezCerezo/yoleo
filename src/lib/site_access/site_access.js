import { extensionApi } from '../browser/index.js'

/**
 * The part of the browser's `permissions` API that site access uses.
 *
 * @typedef {object} PermissionsApi
 * @property {(permissions: { origins: string[] }) => Promise<boolean>} contains whether every origin is granted
 * @property {(permissions: { origins: string[] }) => Promise<boolean>} request asks the reader, and resolves with whether they granted them
 */

/**
 * Whether YoLeo may fetch from a link's site, and asking the reader for it.
 * YoLeo asks for no site's access at install, only one site at a time when
 * the reader acts on a link there (SE-9, SE-6); without it, the browser
 * blocks the fetch. See docs/design/downloads.md.
 *
 * It uses the browser's `permissions` API unless another is given, such as a
 * fake in tests. Links and origins are the user's: used, never logged (SE-5).
 *
 * @example
 * const siteAccess = new SiteAccess()
 * await siteAccess.has('https://example.com/a.pdf')       // false
 * await siteAccess.request('https://example.com/a.pdf')   // in a page, at the reader's click: true once granted
 */
export class SiteAccess {
  /** @type {PermissionsApi} */
  #permissions

  /**
   * @param {object} [dependencies]
   * @param {PermissionsApi} [dependencies.permissions] the browser's `permissions` API unless given
   */
  constructor ({ permissions = extensionApi().permissions } = {}) {
    this.#permissions = permissions
  }

  /**
   * The origin pattern the browser grants for the link's site, for `http:`
   * and `https:` links. It has no port, which Firefox refuses in a pattern;
   * without one, it covers the site on every port.
   *
   * @param {string} link
   * @returns {string} such as `https://example.com/*`
   */
  originOf (link) {
    const { protocol, hostname } = new URL(link)
    return `${protocol}//${hostname}/*`
  }

  /**
   * Whether YoLeo may fetch from the link's site. With every site granted
   * at once (link marks, PR-8), it is always true.
   *
   * @param {string} link
   * @returns {Promise<boolean>}
   */
  has (link) {
    return this.#permissions.contains({ origins: [this.originOf(link)] })
  }

  /**
   * Asks the reader for the link's site's access. The browser allows it only
   * from a page, during the reader's click, so the preview and Download
   * buttons call it, never the background, before awaiting anything else:
   * Firefox refuses it once the click's handler has awaited.
   *
   * @param {string} link
   * @returns {Promise<boolean>} whether the reader granted it
   */
  request (link) {
    return this.#permissions.request({ origins: [this.originOf(link)] })
  }
}
