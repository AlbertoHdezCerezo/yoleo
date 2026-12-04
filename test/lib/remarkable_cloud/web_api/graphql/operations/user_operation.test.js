import { UserOperation } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/operations/user_operation.js'
import { UserNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/user_node.js'
import { FAKE_USER, RECORDED_USER } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

describe('UserOperation', () => {
  test('asks only for fields the web app\'s recorded query asks for (User is recorded signed out only, with no user)', () => {
    UserNode.definition.fields.forEach(({ name }) => {
      expect(RECORDED_USER.query).toMatch(new RegExp(`^\\s+${name}$`, 'm'))
    })
  })

  describe('.isSignedOut', () => {
    test('is true on the recorded signed-out answer', () => {
      expect(UserOperation.isSignedOut(RECORDED_USER.signedOutResponse.data)).toBe(true)
    })

    test('is false when there is a user', () => {
      expect(UserOperation.isSignedOut({ user: FAKE_USER })).toBe(false)
    })
  })
})
