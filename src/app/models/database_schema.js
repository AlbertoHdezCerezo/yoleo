/**
 * The version of YoLeo's database. Adding a store to `DATABASE_STORES`
 * raises it by one: `Database.open` creates the missing stores on upgrade.
 */
export const DATABASE_VERSION = 3

/**
 * Every store an app model declares with `storedIn` (`src/app/models/`). A
 * spec fails when a model's store is missing from the list.
 */
export const DATABASE_STORES = Object.freeze(['accounts', 'downloadConfigurations', 'jobs', 'downloads', 'attempts', 'notices'])
