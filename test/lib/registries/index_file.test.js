import { readFileSync, statSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import { IndexFile } from '../../../src/lib/registries/index_file.js'
import { NamespaceFolder } from '../../../src/lib/registries/namespace_folder.js'
import { FixtureFolder, HEADER } from '../../support/fixture_folder.js'

let fixture

beforeEach(() => {
  fixture = new FixtureFolder()
})

afterEach(() => {
  fixture.remove()
})

const indexFile = () => new IndexFile({ namespaceFolder: new NamespaceFolder({ path: fixture.path, suffix: '_controller.js' }) })

describe('IndexFile', () => {
  describe('#path', () => {
    test('is its folder\'s index.js', () => {
      expect(indexFile().path).toBe(join(fixture.path, 'index.js'))
    })
  })

  describe('#source', () => {
    test('is the header, then its folder\'s export clauses, one per line', () => {
      fixture.add('icon_controller.js', 'common/text_controller.js')

      expect(indexFile().source).toBe(HEADER +
        "export { IconController as Icon } from './icon_controller.js'\n" +
        "export * as Common from './common/index.js'\n")
    })
  })

  describe('#dumpToIndexJsFile', () => {
    test('writes the source to its folder\'s index.js', () => {
      fixture.add('icon_controller.js')

      indexFile().dumpToIndexJsFile()

      expect(readFileSync(join(fixture.path, 'index.js'), 'utf8')).toBe(indexFile().source)
    })

    test('leaves an index that already has the source untouched, so watchers see no change', () => {
      fixture.add('icon_controller.js')
      indexFile().dumpToIndexJsFile()
      const past = new Date('2026-01-01T00:00:00Z')
      utimesSync(join(fixture.path, 'index.js'), past, past)

      indexFile().dumpToIndexJsFile()

      expect(statSync(join(fixture.path, 'index.js')).mtime).toEqual(past)
    })
  })
})
