/** @typedef {import('./nodes/base_node.js').BaseNode} BaseNode */

/**
 * Everything one run of an operation knows, given to every validator, before
 * the operation starts and after it ends: always the same properties, with
 * `result` null until the endpoint has answered. Frozen, so a validator
 * cannot change what is sent.
 *
 * @example
 * const context = new RunContext({ input, graphqlClient, operations: OperationsRegistry })
 * await operation.validate(BEFORE_OPERATION_STARTS, context)
 * await operation.validate(AFTER_OPERATION_ENDS, context.withResult(result))
 */
export class RunContext {
  /**
   * @param {object} attributes
   * @param {object} attributes.input what the caller passed to `run`
   * @param {import('./client.js').GraphqlClient} attributes.graphqlClient sends the operations a validator needs
   * @param {typeof import('./operations_registry.js').OperationsRegistry} attributes.operations every operation YoLeo
   *   sends; given here because a validator cannot import an operation (every operation imports the validators)
   * @param {BaseNode | null} [attributes.result] what the endpoint answered, read
   */
  constructor ({ input, graphqlClient, operations, result = null }) {
    /** @type {object} */
    this.input = input
    /** @type {import('./client.js').GraphqlClient} */
    this.graphqlClient = graphqlClient
    /** @type {typeof import('./operations_registry.js').OperationsRegistry} */
    this.operations = operations
    /** @type {BaseNode | null} */
    this.result = result
    Object.freeze(this)
  }

  /**
   * The same run, once the endpoint has answered.
   *
   * @param {BaseNode | null} result
   * @returns {RunContext}
   */
  withResult (result) {
    return new RunContext({ ...this, result })
  }
}
