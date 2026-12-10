/** How a date is written out on the site: 1 December 2026. */
const DATE_FORMAT = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

/**
 * @param {string} date YYYY-MM-DD
 * @returns {string} the date written out: 1 December 2026
 */
export const formatDate = (date) => DATE_FORMAT.format(new Date(`${date}T00:00:00Z`))
