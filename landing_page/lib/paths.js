// The site's address on its host: `/` by default, or the `base` the build is
// given. Outside Vite (in Jest) there is no import.meta.env.
const BASE = import.meta.env?.BASE_URL ?? '/'

/**
 * The address of a page of the site, or of a part of one, from the site's
 * root: `pathTo('bitacora/')`, `pathTo('#features')`.
 *
 * @param {string} path the page from the site's root, without a leading `/`
 * @returns {string}
 */
export const pathTo = (path) => `${BASE}${path}`
