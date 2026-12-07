/**
 * The browser's `permissions` API, for site access: the origins granted,
 * `contains`, and `request`, which the reader accepts or refuses. A granted
 * request adds its origins. Origins are compared as written, as the patterns
 * `SiteAccess` asks for are.
 *
 * @example
 * const permissions = new FakePermissions({ granted: ['https://site.example/*'] })
 * await permissions.contains({ origins: ['https://site.example/*'] })   // true
 * await new FakePermissions({ accepts: false }).request({ origins: ['https://other.example/*'] })   // false
 */
export class FakePermissions {
  /** @type {Set<string>} the origins granted */
  granted
  /** @type {Array<{ origins: string[] }>} every request, oldest first */
  requests = []

  /**
   * @param {object} [options]
   * @param {string[]} [options.granted] the origins granted from the start; none unless given
   * @param {boolean} [options.accepts] whether the reader grants what is requested; true unless given
   */
  constructor ({ granted = [], accepts = true } = {}) {
    this.granted = new Set(granted)
    this.accepts = accepts
  }

  /**
   * @param {{ origins: string[] }} permissions
   * @returns {Promise<boolean>} whether every origin is granted
   */
  async contains ({ origins }) {
    return origins.every((origin) => this.granted.has(origin))
  }

  /**
   * @param {{ origins: string[] }} permissions
   * @returns {Promise<boolean>} whether the reader granted them
   */
  async request ({ origins }) {
    this.requests.push({ origins })
    if (this.accepts) origins.forEach((origin) => this.granted.add(origin))
    return this.accepts
  }
}
