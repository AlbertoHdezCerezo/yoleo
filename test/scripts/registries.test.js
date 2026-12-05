import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Registry, RegistryError, writeRegistries } from '../../scripts/registries.js'

const HEADER = '// Written by scripts/registries.js from the files in this folder. Do not edit.\n'

describe('Registry', () => {
  let folder

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'registry-'))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true })
  })

  const add = (...files) => files.forEach((file) => writeFileSync(join(folder, file), ''))
  const index = () => readFileSync(join(folder, 'index.js'), 'utf8')
  const registry = () => new Registry({ folder, suffix: '_operation.js' })

  describe('#write', () => {
    test('re-exports every file\'s class in name order, under its name without the suffix', () => {
      add('user_operation.js', 'create_folder_operation.js')

      registry().write()

      expect(index()).toBe(HEADER +
        "export { CreateFolderOperation as CreateFolder } from './create_folder_operation.js'\n" +
        "export { UserOperation as User } from './user_operation.js'\n")
    })

    test('lists a file added since the last write, and leaves out its own index', () => {
      add('user_operation.js')
      registry().write()
      add('folders_operation.js')

      registry().write()

      expect(index()).toBe(HEADER +
        "export { FoldersOperation as Folders } from './folders_operation.js'\n" +
        "export { UserOperation as User } from './user_operation.js'\n")
    })

    test('leaves an index that already lists every file untouched, so watchers see no change', () => {
      add('user_operation.js')
      registry().write()
      const past = new Date('2026-01-01T00:00:00Z')
      utimesSync(join(folder, 'index.js'), past, past)

      registry().write()

      expect(statSync(join(folder, 'index.js')).mtime).toEqual(past)
    })

    test('refuses a file whose name does not end with the suffix, and writes nothing', () => {
      add('user_operation.js', 'helpers.js')

      expect(() => registry().write()).toThrow(RegistryError)
      expect(() => index()).toThrow()
    })
  })
})

describe('writeRegistries', () => {
  const OPERATIONS = fileURLToPath(new URL('../../src/lib/remarkable_cloud/web_api/graphql/operations/', import.meta.url))

  test('writes the operations registry, one line per file in operations/', () => {
    rmSync(join(OPERATIONS, 'index.js'), { force: true })

    writeRegistries()

    const files = readdirSync(OPERATIONS).filter((file) => file !== 'index.js')
    const lines = readFileSync(join(OPERATIONS, 'index.js'), 'utf8').split('\n').filter((line) => line.startsWith('export'))
    expect(lines).toHaveLength(files.length)
  })
})
