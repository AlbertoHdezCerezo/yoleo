/** @type {Map<object, Function>} each page manager whose `call` was replaced → its own `call` */
const ownCalls = new Map()

/**
 * Page managers that answer from a script, in place of the browser's tabs,
 * the vault or the reMarkable cloud: their `call` is replaced until
 * `restore()`, as the specs replace it with `jest.spyOn`. A story answers
 * the page managers its views call this way, and so does the website's
 * guided demo, which runs the extension's own card with no extension
 * around it.
 *
 * @example
 * const calls = ScriptedCalls.replace(new Map([[Managers.Downloads.Preview, async (link) => scriptedPreview]]))
 * await Managers.Downloads.Preview.call(link) // scriptedPreview
 * calls.restore()
 */
export class ScriptedCalls {
  /** @type {Map<object, Function>} */
  #calls

  /**
   * Replaces each manager's `call` with the script's.
   *
   * @param {Map<object, Function>} calls page manager → what its `call` does instead
   * @returns {ScriptedCalls}
   */
  static replace (calls) {
    calls.forEach((call, Manager) => {
      if (!ownCalls.has(Manager)) ownCalls.set(Manager, Manager.call)
      Manager.call = call
    })
    return new ScriptedCalls(calls)
  }

  /** @param {Map<object, Function>} calls the ones `replace` set */
  constructor (calls) {
    this.#calls = calls
  }

  /** Gives each manager its own `call` back, unless something replaced it again since. */
  restore () {
    this.#calls.forEach((call, Manager) => {
      if (Manager.call === call) Manager.call = ownCalls.get(Manager)
    })
  }
}
