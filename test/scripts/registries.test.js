import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Namespaces, Registry, RegistryError } from '../../scripts/registries.js'

const HEADER = '// Written by scripts/registries.js from the files in this folder. Do not edit.\n'
const WATCH_TIMEOUT_MS = 5000

let folder

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'registry-'))
})

afterEach(() => {
  rmSync(folder, { recursive: true })
})

const add = (...paths) => paths.forEach((path) => {
  mkdirSync(join(folder, path, '..'), { recursive: true })
  writeFileSync(join(folder, path), '')
})
const index = (subfolder = '') => readFileSync(join(folder, subfolder, 'index.js'), 'utf8')

// Adds the files until the watcher has written what is expected: fs.watch reports changes a moment
// later, and on macOS misses those made before its stream has started.
const addUntil = async (paths, read, expected) => {
  const startedAt = Date.now()
  while (Date.now() - startedAt < WATCH_TIMEOUT_MS) {
    add(...paths)
    await new Promise((resolve) => setTimeout(resolve, 50))
    try {
      if (read() === expected) return
    } catch {} // not written yet
  }
  expect(read()).toBe(expected)
}

describe('Registry', () => {
  const registry = () => new Registry({ folder, suffix: '_operation.js' })

  describe('#write', () => {
    test('re-exports every file\'s class in name order, under its name without the suffix', () => {
      add('user_operation.js', 'create_folder_operation.js')

      registry().write()

      expect(index()).toBe(HEADER +
        "export { CreateFolderOperation as CreateFolder } from './create_folder_operation.js'\n" +
        "export { UserOperation as User } from './user_operation.js'\n")
    })

    test('leaves out the files without the suffix, its own index included', () => {
      add('user_operation.js', 'user.stories.js', 'icons.js')
      registry().write()

      registry().write()

      expect(index()).toBe(HEADER + "export { UserOperation as User } from './user_operation.js'\n")
    })

    test('leaves out the base class kept next to the files', () => {
      add('user_operation.js', 'base_operation.js')

      registry().write()

      expect(index()).toBe(HEADER + "export { UserOperation as User } from './user_operation.js'\n")
    })

    test('leaves an index that already lists every file untouched, so watchers see no change', () => {
      add('user_operation.js')
      registry().write()
      const past = new Date('2026-01-01T00:00:00Z')
      utimesSync(join(folder, 'index.js'), past, past)

      registry().write()

      expect(statSync(join(folder, 'index.js')).mtime).toEqual(past)
    })
  })

  describe('#watch', () => {
    test('writes the index again when a file is added', async () => {
      add('user_operation.js')
      registry().write()
      const watcher = registry().watch()

      try {
        await addUntil(['folders_operation.js'], index, HEADER +
          "export { FoldersOperation as Folders } from './folders_operation.js'\n" +
          "export { UserOperation as User } from './user_operation.js'\n")
      } finally {
        watcher.close()
      }
    })
  })
})

describe('Namespaces', () => {
  const namespaces = () => new Namespaces({ folder, suffix: '_controller.js' })

  describe('#write', () => {
    test('writes each subfolder\'s index, and its own re-exports each one as a namespace', () => {
      add('common/icon_controller.js', 'common/icon.stories.js', 'new_download/form_controller.js')

      namespaces().write()

      expect(index()).toBe(HEADER +
        "export * as Common from './common/index.js'\n" +
        "export * as NewDownload from './new_download/index.js'\n")
      expect(index('common')).toBe(HEADER + "export { IconController as Icon } from './icon_controller.js'\n")
      expect(index('new_download')).toBe(HEADER + "export { FormController as Form } from './form_controller.js'\n")
    })

    test('writes an index for every folder at any depth, re-exporting its members and then its subfolders', () => {
      add('surfaces/manager/sections/downloads_section_controller.js', 'surfaces/manager/layout_controller.js', 'surfaces/popup/layout_controller.js')

      namespaces().write()

      expect(index()).toBe(HEADER + "export * as Surfaces from './surfaces/index.js'\n")
      expect(index('surfaces')).toBe(HEADER +
        "export * as Manager from './manager/index.js'\n" +
        "export * as Popup from './popup/index.js'\n")
      expect(index('surfaces/manager')).toBe(HEADER +
        "export { LayoutController as Layout } from './layout_controller.js'\n" +
        "export * as Sections from './sections/index.js'\n")
      expect(index('surfaces/manager/sections')).toBe(HEADER + "export { DownloadsSectionController as DownloadsSection } from './downloads_section_controller.js'\n")
    })

    test('leaves out a folder with no member at any depth, such as a mixins/ folder', () => {
      add('common/icon_controller.js', 'common/mixins/floating.js', 'helpers/deep/format.js')

      namespaces().write()

      expect(index()).toBe(HEADER + "export * as Common from './common/index.js'\n")
      expect(index('common')).toBe(HEADER + "export { IconController as Icon } from './icon_controller.js'\n")
      expect(existsSync(join(folder, 'common/mixins/index.js'))).toBe(false)
    })

    test('re-exports another root under the namespace of its name, whose top-level files belong to it', () => {
      add('app/components/downloads/row_controller.js', 'lib/ui/button_controller.js', 'lib/ui/forms/field_controller.js')

      new Namespaces({ folder: join(folder, 'app/components'), suffix: '_controller.js', roots: { Ui: join(folder, 'lib/ui') } }).write()

      expect(index('app/components')).toBe(HEADER +
        "export * as Downloads from './downloads/index.js'\n" +
        "export * as Ui from '../../lib/ui/index.js'\n")
      expect(index('lib/ui')).toBe(HEADER +
        "export { ButtonController as Button } from './button_controller.js'\n" +
        "export * as Forms from './forms/index.js'\n")
      expect(index('lib/ui/forms')).toBe(HEADER + "export { FieldController as Field } from './field_controller.js'\n")
    })

    test('leaves out the files at the top of the tree, which would have no namespace', () => {
      add('stray_controller.js', 'common/icon_controller.js')

      namespaces().write()

      expect(index()).toBe(HEADER + "export * as Common from './common/index.js'\n")
    })

    test('refuses a member and a folder of the same name, which one index cannot both export', () => {
      add('common/forms_controller.js', 'common/forms/field_controller.js')

      expect(() => namespaces().write()).toThrow(RegistryError)
    })

    test('refuses another root named like a folder of the tree', () => {
      add('app/ui/row_controller.js', 'lib/ui/button_controller.js')

      expect(() => new Namespaces({ folder: join(folder, 'app'), suffix: '_controller.js', roots: { Ui: join(folder, 'lib/ui') } }).write()).toThrow(RegistryError)
    })

    test('re-exports each file\'s named class, for namespaces of named exports such as the managers', () => {
      add('downloads/start_manager.js', 'downloads/base_downloads_manager.js', 'account/disconnect_manager.js')

      new Namespaces({ folder, suffix: '_manager.js' }).write()

      expect(index()).toBe(HEADER +
        "export * as Account from './account/index.js'\n" +
        "export * as Downloads from './downloads/index.js'\n")
      expect(index('downloads')).toBe(HEADER + "export { StartManager as Start } from './start_manager.js'\n")
      expect(index('account')).toBe(HEADER + "export { DisconnectManager as Disconnect } from './disconnect_manager.js'\n")
    })
  })

  describe('#watch', () => {
    test('writes the indexes again when a file or a namespace is added', async () => {
      add('common/icon_controller.js')
      namespaces().write()
      const watchers = namespaces().watch()

      try {
        await addUntil(['common/text_controller.js', 'history/entry_controller.js'], () => index('common'), HEADER +
          "export { IconController as Icon } from './icon_controller.js'\n" +
          "export { TextController as Text } from './text_controller.js'\n")
        await addUntil([], index, HEADER +
          "export * as Common from './common/index.js'\n" +
          "export * as History from './history/index.js'\n")
      } finally {
        watchers.forEach((watcher) => watcher.close())
      }
    })

    test('writes the indexes again when a file is added to another root', async () => {
      add('app/downloads/row_controller.js', 'ui/button_controller.js')
      const tree = () => new Namespaces({ folder: join(folder, 'app'), suffix: '_controller.js', roots: { Ui: join(folder, 'ui') } })
      tree().write()
      const watchers = tree().watch()

      try {
        await addUntil(['ui/forms/field_controller.js'], () => index('ui'), HEADER +
          "export { ButtonController as Button } from './button_controller.js'\n" +
          "export * as Forms from './forms/index.js'\n")
      } finally {
        watchers.forEach((watcher) => watcher.close())
      }
    })
  })
})
