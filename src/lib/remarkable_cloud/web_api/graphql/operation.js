/**
 * One GraphQL query or mutation of the web app's API, as the web app sends it.
 * Every operation YoLeo uses is in the `OperationsRegistry`.
 *
 * Most operations show that YoLeo is signed out with an `UNAUTHENTICATED`
 * error, which `GraphqlResponse` sees by itself. A read answers as if nothing were
 * there instead (`User` answers `{ user: null }`), so such an operation says
 * how to tell with `signedOutWhen`.
 *
 * @example
 * static USER = new GraphqlOperation({
 *   name: 'User',
 *   query: 'query User {\n  user {\n …',
 *   signedOutWhen: (data) => data.user === null
 * })
 * const data = await graphqlClient.run(OperationsRegistry.USER)
 */
export class GraphqlOperation {
  /** @type {(data: object) => boolean} */
  #signedOutWhen

  /**
   * @param {object} attributes
   * @param {string} attributes.name the operation's name, as in its text (`'User'`)
   * @param {string} attributes.query its text, as recorded
   * @param {(data: object) => boolean} [attributes.signedOutWhen] whether its
   *   `data` means YoLeo is signed out; never, unless given
   */
  constructor ({ name, query, signedOutWhen = () => false }) {
    /** @type {string} */
    this.name = name
    /** @type {string} */
    this.query = query
    this.#signedOutWhen = signedOutWhen
  }

  /**
   * The body of the request that sends this operation: a JSON array holding
   * it alone, as the web app sends it.
   *
   * @param {object} variables the operation's variables
   * @returns {string}
   */
  bodyFor (variables) {
    return JSON.stringify([{ operationName: this.name, variables, query: this.query }])
  }

  /**
   * Whether the operation's `data` means YoLeo is signed out.
   *
   * @param {object} data the `data` of its answer
   * @returns {boolean}
   */
  isSignedOut (data) {
    return this.#signedOutWhen(data)
  }
}
