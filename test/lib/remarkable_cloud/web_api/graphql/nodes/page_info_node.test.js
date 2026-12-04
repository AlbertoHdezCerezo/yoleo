import { PageInfoNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/page_info_node.js'
import { RECORDED_OPERATIONS } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

describe('PageInfoNode', () => {
  describe('.fromGraphql', () => {
    test('reads the recorded page info of Folders', () => {
      const pageInfo = PageInfoNode.fromGraphql(RECORDED_OPERATIONS.Folders.response.data.folders.pageInfo)

      expect(pageInfo).toMatchObject({ hasNext: false, count: 3, offset: 0 })
    })
  })
})
