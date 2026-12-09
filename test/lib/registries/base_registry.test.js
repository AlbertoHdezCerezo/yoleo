import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { DeclarationError } from '../../../src/lib/declarations/index.js'
import { BaseRegistry, RegistryError } from '../../../src/lib/registries/index.js'
import { FixtureFolder, HEADER } from '../../support/fixture_folder.js'

const WATCH_TIMEOUT_MS = 5000

let fixture

beforeEach(() => {
  fixture = new FixtureFolder()
})

afterEach(() => {
  fixture.remove()
})

class ComponentsRegistry extends BaseRegistry {
  static {
    this.files('_controller.js')
    this.root('lib/ui', { namespace: 'Ui' })
    this.root('app/components')
  }
}

class OperationsRegistry extends BaseRegistry {
  static {
    this.files('_operation.js')
    this.root('operations', { namespace: 'Operations' })
  }
}

// Adds the files until the watcher has written what is expected: fs.watch reports changes a moment
// later, and on macOS misses those made before its stream has started.
const addUntil = async (paths, read, expected, startedAt = Date.now()) => {
  fixture.add(...paths)
  await new Promise((resolve) => setTimeout(resolve, 50))
  const written = (() => {
    try {
      return read()
    } catch {
      return null // not written yet
    }
  })()
  if (written === expected) return
  if (Date.now() - startedAt >= WATCH_TIMEOUT_MS) return expect(written).toBe(expected)
  return addUntil(paths, read, expected, startedAt)
}

describe('BaseRegistry', () => {
  describe('#rootFolders', () => {
    test('are its declared roots under the source folder, those with a namespace first', () => {
      const rootFolders = new ComponentsRegistry({ source: fixture.path }).rootFolders

      expect(rootFolders.map(({ path }) => path)).toEqual([join(fixture.path, 'lib/ui'), join(fixture.path, 'app/components')])
    })
  })

  describe('#generateExportIndex', () => {
    test('writes the index of every root, the one without a namespace re-exporting the others', () => {
      fixture.add('app/components/surfaces/manager/sections/downloads_section_controller.js', 'lib/ui/button_controller.js')

      new ComponentsRegistry({ source: fixture.path }).generateExportIndex()

      expect(fixture.index('app/components')).toBe(HEADER +
        "export * as Surfaces from './surfaces/index.js'\n" +
        "export * as Ui from '../../lib/ui/index.js'\n")
      expect(fixture.index('app/components/surfaces/manager/sections')).toBe(HEADER +
        "export { DownloadsSectionController as DownloadsSection } from './downloads_section_controller.js'\n")
      expect(fixture.index('lib/ui')).toBe(HEADER + "export { ButtonController as Button } from './button_controller.js'\n")
    })

    test('writes the index of a lone root with a namespace in it, as for a flat folder', () => {
      fixture.add('operations/user_operation.js', 'operations/base_operation.js')

      new OperationsRegistry({ source: fixture.path }).generateExportIndex()

      expect(fixture.index('operations')).toBe(HEADER + "export { UserOperation as User } from './user_operation.js'\n")
    })

    test('writes an index for a root with nothing to export yet', () => {
      mkdirSync(join(fixture.path, 'operations'))

      new OperationsRegistry({ source: fixture.path }).generateExportIndex()

      expect(fixture.index('operations')).toBe(HEADER)
    })

    test('refuses a registry whose declarations are wrong', () => {
      class TwoRootsRegistry extends BaseRegistry {
        static {
          this.files('_controller.js')
          this.root('app')
          this.root('other')
        }
      }

      expect(() => new TwoRootsRegistry({ source: fixture.path }).generateExportIndex()).toThrow(DeclarationError)
    })
  })

  describe('#watch', () => {
    test('writes the indexes again when a file or a folder is added under any root', async () => {
      fixture.add('app/components/common/icon_controller.js', 'lib/ui/button_controller.js')
      const registry = new ComponentsRegistry({ source: fixture.path })
      registry.generateExportIndex()
      const watchers = registry.watch({ onError: (error) => { throw error } })

      try {
        await addUntil(['app/components/history/entry_controller.js'], () => fixture.index('app/components'), HEADER +
          "export * as Common from './common/index.js'\n" +
          "export * as History from './history/index.js'\n" +
          "export * as Ui from '../../lib/ui/index.js'\n")
        await addUntil(['lib/ui/forms/field_controller.js'], () => fixture.index('lib/ui'), HEADER +
          "export { ButtonController as Button } from './button_controller.js'\n" +
          "export * as Forms from './forms/index.js'\n")
      } finally {
        watchers.forEach((watcher) => watcher.close())
      }
    })

    test('tells onError when the indexes can\'t be written, and writes them again once the name is fixed', async () => {
      fixture.add('app/components/common/icon_controller.js', 'lib/ui/button_controller.js')
      const registry = new ComponentsRegistry({ source: fixture.path })
      registry.generateExportIndex()
      const errors = []
      const watchers = registry.watch({ onError: (error) => errors.push(error) })

      try {
        await addUntil(['app/components/common/forms_controller.js', 'app/components/common/forms/field_controller.js'], () => errors.length > 0, true)
        expect(errors[0]).toBeInstanceOf(RegistryError)
        rmSync(join(fixture.path, 'app/components/common/forms_controller.js'))
        await addUntil(['app/components/history/entry_controller.js'], () => fixture.index('app/components').includes('History'), true)
      } finally {
        watchers.forEach((watcher) => watcher.close())
      }
    })
  })
})
