import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { UserNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/user_node.js'
import { FAKE_USER } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

describe('UserNode', () => {
  describe('.fromGraphql', () => {
    test('reads the user\'s sub and e-mail address, and nothing else', () => {
      const user = UserNode.fromGraphql(FAKE_USER)

      expect({ ...user }).toEqual({ sub: FAKE_USER.sub, email: FAKE_USER.email })
    })

    test('fails with a ProtocolError when the user has no sub', () => {
      expect(() => UserNode.fromGraphql({ ...FAKE_USER, sub: null })).toThrow(WebApi.ProtocolError)
    })
  })
})
