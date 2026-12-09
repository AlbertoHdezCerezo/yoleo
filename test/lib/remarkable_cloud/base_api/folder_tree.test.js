import { Logger, MemoryLogStore } from '../../../../src/lib/logging/index.js'
import { FolderTree } from '../../../../src/lib/remarkable_cloud/base_api/folder_tree.js'
import { FakeApi, FakeCloud } from '../../../support/remarkable_cloud/fake_api.js'

/** The tree of a fake cloud's folders, made from paths whose names are all different, and each folder by name. */
async function aTree (paths) {
  const cloud = new FakeCloud({ folders: paths })
  const account = await FakeApi.connect({ cloud, logger: new Logger({ store: new MemoryLogStore() }) })
  const folders = await account.fileSystem.listFolders()
  return { tree: new FolderTree(folders), named: name => folders.find(folder => folder.name === name) }
}

/** @returns {object} what a TreeFolder gives */
const shown = ({ id, name, path, hasChildren }) => ({ id, name, path, hasChildren })

describe('FolderTree', () => {
  describe('#childrenOf', () => {
    test('gives the top-level folders for null, by name', async () => {
      const { tree, named } = await aTree(['/Papers', '/Books/Novels', '/Articles'])

      expect(tree.childrenOf(null).map(shown)).toEqual([
        { id: named('Articles').id, name: 'Articles', path: '/Articles', hasChildren: false },
        { id: named('Books').id, name: 'Books', path: '/Books', hasChildren: true },
        { id: named('Papers').id, name: 'Papers', path: '/Papers', hasChildren: false }
      ])
    })

    test("gives a folder's folders, by name, with their paths from the top level", async () => {
      const { tree, named } = await aTree(['/Books/Novels/Classics', '/Books/Essays'])

      expect(tree.childrenOf(named('Books').id).map(shown)).toEqual([
        { id: named('Essays').id, name: 'Essays', path: '/Books/Essays', hasChildren: false },
        { id: named('Novels').id, name: 'Novels', path: '/Books/Novels', hasChildren: true }
      ])
    })

    test('gives none for an id no folder has', async () => {
      const { tree } = await aTree(['/Books'])

      expect(tree.childrenOf('missing-folder-fixture')).toEqual([])
    })
  })

  describe('#pathOf', () => {
    test('is a top-level folder\'s name after a slash', async () => {
      const { tree, named } = await aTree(['/Books'])

      expect(tree.pathOf(named('Books'))).toBe('/Books')
    })

    test('names every folder from the top level', async () => {
      const { tree, named } = await aTree(['/Books/Novels/Classics'])

      expect(tree.pathOf(named('Classics'))).toBe('/Books/Novels/Classics')
    })
  })

  describe('#hasChildren', () => {
    test('is whether any folder is in it', async () => {
      const { tree, named } = await aTree(['/Books/Novels'])

      expect(tree.hasChildren(named('Books'))).toBe(true)
      expect(tree.hasChildren(named('Novels'))).toBe(false)
    })
  })
})
