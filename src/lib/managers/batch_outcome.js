/**
 * An item of a batch that was not done, and why (SH-5).
 *
 * @example
 * new BatchFailure({ id: defaultId, reason: 'DEFAULT' })
 */
export class BatchFailure {
  /**
   * @param {object} options
   * @param {string} options.id the item's id
   * @param {string} options.reason why it was not done, one of the batch's own reasons
   */
  constructor ({ id, reason }) {
    /** @type {string} */
    this.id = id
    /** @type {string} */
    this.reason = reason
    Object.freeze(this)
  }
}

/**
 * What a batch did, item by item, never stopping at a failure (SH-5): the
 * ids done, and a `BatchFailure` for each other one.
 *
 * @example
 * const outcome = await Configurations.Delete.call([a, b, defaultId])
 * outcome.succeeded // [a, b]
 * outcome.failed    // [BatchFailure { id: defaultId, reason: 'DEFAULT' }]
 */
export class BatchOutcome {
  /**
   * @param {object} options
   * @param {string[]} options.succeeded the ids done, in the order given
   * @param {BatchFailure[]} options.failed the others, in the order given
   */
  constructor ({ succeeded, failed }) {
    /** @type {string[]} */
    this.succeeded = succeeded
    /** @type {BatchFailure[]} */
    this.failed = failed
    Object.freeze(this)
  }
}
