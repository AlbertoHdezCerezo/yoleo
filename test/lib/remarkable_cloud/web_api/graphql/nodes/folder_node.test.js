import { WebApi } from '../../../../../../src/lib/remarkable_cloud/web_api/web_api.js'
import { FolderNode } from '../../../../../../src/lib/remarkable_cloud/web_api/graphql/nodes/folder_node.js'
import { RECORDED_OPERATIONS } from '../../../../../support/remarkable_cloud/web_cloud_stub.js'

const RECORDED = RECORDED_OPERATIONS.Folders.response.data.folders.nodes
const [INNER, TRASHED, TOP_LEVEL] = RECORDED

// A folder node with these values.
const aFolder = (values) => FolderNode.fromGraphql({ __typename: 'Folder', name: 'Folder', ...values })

describe('FolderNode', () => {
  describe('.fromGraphql', () => {
    test('reads a recorded folder of Folders', () => {
      expect(FolderNode.fromGraphql(INNER)).toMatchObject({ id: INNER.id, name: INNER.name, parentId: INNER.parentId })
    })

    test('reads the recorded folder of CreateFolder', () => {
      const created = RECORDED_OPERATIONS.CreateFolder.response.data.createFolder

      expect(FolderNode.fromGraphql(created)).toMatchObject({ id: created.id, parentId: created.parentId })
    })

    test('reads a folder at the top level, with parentId null', () => {
      expect(FolderNode.fromGraphql(TOP_LEVEL).parentId).toBeNull()
    })

    test('fails with a ProtocolError on a folder without a name', () => {
      expect(() => FolderNode.fromGraphql({ ...INNER, name: null })).toThrow(WebApi.ProtocolError)
    })

    test('fails with a ProtocolError on a document', () => {
      expect(() => FolderNode.fromGraphql(RECORDED_OPERATIONS.Document.response.data.document)).toThrow(WebApi.ProtocolError)
    })
  })

  describe('.outsideTrash', () => {
    test('leaves out the folders in the trash and under a trashed folder, nested ones too', () => {
      const old = aFolder({ id: 'old', parentId: 'trash' })
      const insideOld = aFolder({ id: 'inside-old', parentId: 'old' })
      const deepInsideOld = aFolder({ id: 'deep-inside-old', parentId: 'inside-old' })
      const books = aFolder({ id: 'books', parentId: null })
      const novels = aFolder({ id: 'novels', parentId: 'books' })

      expect(FolderNode.outsideTrash([deepInsideOld, insideOld, old, books, novels])).toEqual([books, novels])
    })

    test('keeps the recorded folders outside the trash', () => {
      const nodes = RECORDED.map((node) => FolderNode.fromGraphql(node))

      expect(FolderNode.outsideTrash(nodes).map(({ id }) => id)).toEqual([INNER.id, TOP_LEVEL.id])
    })
  })

  describe('#isAtTopLevel', () => {
    test.each([
      ['null, as reads give it', null, true],
      ['"root", as CreateFolder echoes it', 'root', true],
      ['another folder', 'books', false],
      ['the trash', 'trash', false]
    ])('when its parent is %s: %s', (_, parentId, atTopLevel) => {
      expect(aFolder({ id: 'f', parentId }).isAtTopLevel).toBe(atTopLevel)
    })
  })

  describe('#isInTrash', () => {
    test('is true when its parent is the trash', () => {
      expect(FolderNode.fromGraphql(TRASHED).isInTrash).toBe(true)
    })

    test('is false under a trashed folder: it keeps its own parent', () => {
      expect(aFolder({ id: 'inside-old', parentId: TRASHED.id }).isInTrash).toBe(false)
    })
  })
})
