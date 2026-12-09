/**
 * The attributes of a model as it was last read or saved, to tell which
 * ones changed since. Values are compared as JSON, so an array or an object
 * changed in place counts as changed; every attribute type survives JSON.
 *
 * @example
 * const saved = new SavedValues({ status: 'queued', attempts: [] })
 * saved.changesIn({ status: 'running', attempts: [] }) // { status: 'running' }
 */
export class SavedValues {
  /** @type {Map<string, string | undefined>} attribute name → its value as JSON */
  #json

  /** @param {Record<string, unknown>} values every attribute by name, as `toObject()` returns them */
  constructor (values) {
    this.#json = new Map(Object.entries(values).map(([name, value]) => [name, JSON.stringify(value)]))
  }

  /**
   * @param {Record<string, unknown>} values every attribute by name, as `toObject()` returns them now
   * @returns {Record<string, unknown>} the attributes whose value differs from the saved one, by name
   */
  changesIn (values) {
    return Object.fromEntries(Object.entries(values).filter(([name, value]) => JSON.stringify(value) !== this.#json.get(name)))
  }
}
