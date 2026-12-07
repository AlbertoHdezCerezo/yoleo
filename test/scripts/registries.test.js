import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Namespaces, Registry } from '../../scripts/registries.js'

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

    test('re-exports each file\'s default export, for a registry of default exports', () => {
      add('progress_bar_controller.js')

      new Registry({ folder, suffix: '_controller.js', defaultExport: true }).write()

      expect(index()).toBe(HEADER + "export { default as ProgressBar } from './progress_bar_controller.js'\n")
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
  const namespaces = () => new Namespaces({ folder, suffix: '_controller.js', defaultExport: true })

  describe('#write', () => {
    test('writes each subfolder\'s index, and its own re-exports each one as a namespace', () => {
      add('common/icon_controller.js', 'common/icon.stories.js', 'new_download/form_controller.js')

      namespaces().write()

      expect(index()).toBe(HEADER +
        "export * as Common from './common/index.js'\n" +
        "export * as NewDownload from './new_download/index.js'\n")
      expect(index('common')).toBe(HEADER + "export { default as Icon } from './icon_controller.js'\n")
      expect(index('new_download')).toBe(HEADER + "export { default as Form } from './form_controller.js'\n")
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
      const watcher = namespaces().watch()

      try {
        await addUntil(['common/text_controller.js', 'history/entry_controller.js'], () => index('common'), HEADER +
          "export { default as Icon } from './icon_controller.js'\n" +
          "export { default as Text } from './text_controller.js'\n")
        await addUntil([], index, HEADER +
          "export * as Common from './common/index.js'\n" +
          "export * as History from './history/index.js'\n")
      } finally {
        watcher.close()
      }
    })
  })
})
