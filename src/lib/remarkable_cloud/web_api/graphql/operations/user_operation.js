import { GraphqlOperation } from '../operation.js'
import { UserNode } from '../nodes/user_node.js'

/** Who is signed in. Signed out, it answers `{ user: null }` with no error. */
export class UserOperation extends GraphqlOperation {
  static {
    this.query('User')
    this.endpoint('user')
    this.returns(UserNode)
    this.signedOutWhen((data) => data.user === null)
  }
}
