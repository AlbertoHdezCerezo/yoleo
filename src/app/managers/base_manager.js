import { NotImplementedError } from './errors.js'

/**
 * The base class of every manager: one thing YoLeo can be asked to do, as a
 * Rails service object. A manager defines one `call`, takes plain arguments
 * and returns models or a small named result (`BatchOutcome`); it throws the
 * models' errors, and keeps its helpers as private instance methods. Views
 * find it as `Managers.<Area>.<Name>` and run it with the static `call`,
 * which builds a fresh instance for each run. See docs/design/managers.md.
 *
 * @example
 * export class MarkReadManager extends BaseManager {
 *   async call (ids) {
 *     return eachNotice(ids, notice => notice.markRead())
 *   }
 * }
 *
 * // a view
 * const outcome = await Managers.Notices.MarkRead.call(ids)
 */
export class BaseManager {
  /**
   * Runs the manager: builds one and calls it with the arguments given.
   *
   * @param {...unknown} args the manager's own arguments
   * @returns {Promise<unknown>} what the manager's `call` returns
   */
  static async call (...args) {
    return new this().call(...args)
  }

  /**
   * What the manager does; each manager defines it.
   *
   * @returns {Promise<unknown>}
   * @throws {NotImplementedError} when the manager does not define it
   */
  async call () {
    throw new NotImplementedError(`${this.constructor.name} defines no call`)
  }
}
