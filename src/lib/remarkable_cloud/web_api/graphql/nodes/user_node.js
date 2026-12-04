import { BaseNode } from './base_node.js'

/**
 * Who is signed in: `sub` is the account's stable id, and `email` its
 * address. YoLeo asks for nothing else about the user (SE-5).
 *
 * @example
 * const user = await graphqlClient.run(OperationsRegistry.USER)
 * user.sub   // 'auth0|…'
 */
export class UserNode extends BaseNode {
  static typename = 'User'

  static fields = {
    sub: BaseNode.string(),
    email: BaseNode.string()
  }
}
