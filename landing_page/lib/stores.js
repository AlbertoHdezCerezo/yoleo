/** The store band's id, which "Add to your browser" and "Get YoLeo" lead to: `#install`. */
export const INSTALL_ID = 'install'

/**
 * The stores YoLeo is published in, in the order the store band shows them.
 * Placeholders until YoLeo is released: each leads to the store band, which
 * says the store pages open then.
 *
 * @type {ReadonlyArray<{ name: string, href: string }>}
 */
export const STORES = Object.freeze([
  { name: 'Chrome Web Store', href: `#${INSTALL_ID}` },
  { name: 'Firefox Add-ons', href: `#${INSTALL_ID}` },
  { name: 'Edge Add-ons', href: `#${INSTALL_ID}` }
])
