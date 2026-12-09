import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { NamespaceFolder } from '../../../src/lib/registries/namespace_folder.js'
import { RegistryError } from '../../../src/lib/registries/index.js'
import { FixtureFolder, HEADER } from '../../support/fixture_folder.js'

let fixture

beforeEach(() => {
  fixture = new FixtureFolder()
})

afterEach(() => {
  fixture.remove()
})

const folder = (path = '') => new NamespaceFolder({ path: join(fixture.path, path), suffix: '_component.js' })

describe('NamespaceFolder', () => {
  describe('#name', () => {
    test('is its folder\'s name, in PascalCase', () => {
      expect(folder('new_download').name).toBe('NewDownload')
    })
  })

  describe('#entryFiles', () => {
    test('are its files ending with the suffix, by name, without the other files or the base class', () => {
      fixture.add('text_component.js', 'icon_component.js', 'icon.stories.js', 'icons.js', 'base_component.js')

      expect(folder().entryFiles.map(({ name }) => name)).toEqual(['Icon', 'Text'])
    })
  })

  describe('#nestedNamespaceFolders', () => {
    test('are its subfolders with an entry file at any depth, by name, without the others', () => {
      fixture.add('surfaces/manager/sections/downloads_section_component.js', 'common/icon_component.js', 'mixins/floating.js')

      expect(folder().nestedNamespaceFolders.map(({ name }) => name)).toEqual(['Common', 'Surfaces'])
    })
  })

  describe('#hasFilesOrFolders', () => {
    test('is true for a folder with an entry file at any depth', () => {
      fixture.add('surfaces/manager/sections/downloads_section_component.js')

      expect(folder('surfaces').hasFilesOrFolders).toBe(true)
    })

    test('is false for a folder with none', () => {
      fixture.add('mixins/floating.js', 'mixins/deep/helper.js')

      expect(folder('mixins').hasFilesOrFolders).toBe(false)
    })
  })

  describe('#exportClauses', () => {
    test('export its entry files, then its nested namespace folders', () => {
      fixture.add('manager/layout_component.js', 'manager/sections/downloads_section_component.js')

      expect(folder('manager').exportClauses).toEqual([
        "export { LayoutComponent as Layout } from './layout_component.js'",
        "export * as Sections from './sections/index.js'"
      ])
    })
  })

  describe('#exportClauseFrom', () => {
    test('re-exports it as a namespace from its parent\'s index', () => {
      expect(folder('new_download').exportClauseFrom(folder())).toBe("export * as NewDownload from './new_download/index.js'")
    })
  })

  describe('#generateExportIndex', () => {
    test('writes its index.js and every nested namespace folder\'s, at any depth', () => {
      fixture.add('surfaces/manager/layout_component.js', 'surfaces/manager/sections/downloads_section_component.js', 'surfaces/popup/layout_component.js')

      folder('surfaces').generateExportIndex()

      expect(fixture.index('surfaces')).toBe(HEADER +
        "export * as Manager from './manager/index.js'\n" +
        "export * as Popup from './popup/index.js'\n")
      expect(fixture.index('surfaces/manager')).toBe(HEADER +
        "export { LayoutComponent as Layout } from './layout_component.js'\n" +
        "export * as Sections from './sections/index.js'\n")
      expect(fixture.index('surfaces/manager/sections')).toBe(HEADER + "export { DownloadsSectionComponent as DownloadsSection } from './downloads_section_component.js'\n")
    })

    test('writes no index in a folder with no entry file at any depth', () => {
      fixture.add('common/icon_component.js', 'common/mixins/floating.js')

      folder('common').generateExportIndex()

      expect(existsSync(join(fixture.path, 'common/mixins/index.js'))).toBe(false)
    })

    test('refuses an entry file and a folder of the same name, which one index cannot both export', () => {
      fixture.add('common/forms_component.js', 'common/forms/field_component.js')

      expect(() => folder('common').generateExportIndex()).toThrow(RegistryError)
    })
  })
})
