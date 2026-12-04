import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { LibraryGenerationNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/library_generation_node.js'
import { RECORDED_OPERATIONS } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

const RECORDED = RECORDED_OPERATIONS.LibraryGeneration.response.data.files

describe('LibraryGenerationNode', () => {
  describe('.fromGraphql', () => {
    test('reads the recorded generation, exactly, and nothing else', () => {
      expect({ ...LibraryGenerationNode.fromGraphql(RECORDED) }).toEqual({ generation: 1796373422233542 })
    })

    test('fails with a ProtocolError when the generation is not a whole number', () => {
      expect(() => LibraryGenerationNode.fromGraphql({ ...RECORDED, generation: String(RECORDED.generation) })).toThrow(WebApi.ProtocolError)
    })
  })
})
