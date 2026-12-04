import { GraphqlOperation } from './operation.js'

/**
 * The registry of the web app's GraphQL API: its address, and every operation
 * YoLeo sends, with the exact text recorded in
 * `test/fixtures/remarkable_cloud/golden/web_api/operations.json`. Each ticket
 * adds the operations it uses, and only those.
 *
 * @example
 * const { user } = await graphqlClient.run(OperationsRegistry.USER)
 */
export class OperationsRegistry {
  /** Where every operation is posted. */
  static URL = 'https://app.remarkable.com/api/graphql'

  /**
   * Who is signed in: its `sub` is the account's id, and its `email`. Signed
   * out, it answers `{ user: null }` with no error.
   */
  static USER = new GraphqlOperation({
    name: 'User',
    query: `query User {
  user {
    name
    email
    familyName
    givenName
    organization
    connection
    organizationDisplayName
    subscription
    emailVerified
    tectonic
    sub
    roles
    __typename
  }
}`,
    signedOutWhen: (data) => data.user === null
  })
}
