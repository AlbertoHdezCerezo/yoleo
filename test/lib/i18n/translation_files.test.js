import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { TranslationFileError, Translations } from '../../../src/lib/i18n/index.js'
import { TranslationFiles } from '../../../src/lib/i18n/translation_files.js'

const WATCH_TIMEOUT_MS = 5000

const LAYOUT = 'en:\n  sections:\n    downloads: Downloads\n  disclaimer: "Not an official reMarkable product"\n'

let root

/**
 * @param {string} path under the root
 * @param {string} content
 */
const write = (path, content) => {
  mkdirSync(join(root, path, '..'), { recursive: true })
  writeFileSync(join(root, path), content)
}

/** @param {string} path under the root */
const read = path => readFileSync(join(root, path), 'utf8')

/**
 * @param {string} path under the root
 * @returns {Promise<Translations>} the compiled module's export, imported fresh
 */
const importCompiled = async path => (await import(`${pathToFileURL(join(root, path))}?${Date.now()}`)).default

// Writes the file until the watcher has done what is expected: fs.watch reports changes a moment later,
// and on macOS misses those made before its stream has started.
const writeUntil = async (path, content, done, startedAt = Date.now()) => {
  write(path, content)
  await new Promise(resolve => setTimeout(resolve, 50))
  if (done()) return
  if (Date.now() - startedAt >= WATCH_TIMEOUT_MS) throw new Error(`the watcher didn't compile ${path} in time`)
  return writeUntil(path, content, done, startedAt)
}

beforeEach(() => {
  // the real path: macOS's temporary folder is behind a link, which the compiled modules' imports don't follow
  root = realpathSync(mkdtempSync(join(tmpdir(), 'translations-')))
  // ES modules, as YoLeo's are
  write('package.json', '{ "type": "module" }')
})

afterEach(() => {
  rmSync(root, { recursive: true })
})

describe('TranslationFiles', () => {
  describe('#compile', () => {
    test('compiles every YAML file under the folder into a module next to it, exporting its Translations', async () => {
      write('app/components/surfaces/base_layout.yml', LAYOUT)
      write('lib/ui/dialog_component.yml', 'en:\n  close: Close\n')

      new TranslationFiles({ root }).compile()
      const layout = await importCompiled('app/components/surfaces/base_layout.yml.js')
      const dialog = await importCompiled('lib/ui/dialog_component.yml.js')

      expect(layout).toBeInstanceOf(Translations)
      expect(layout.t('sections.downloads')).toBe('Downloads')
      expect(layout.t('disclaimer')).toBe('Not an official reMarkable product')
      expect(dialog.t('close')).toBe('Close')
    })

    test('says the module is written, and from which file', () => {
      write('app/components/surfaces/base_layout.yml', LAYOUT)

      new TranslationFiles({ root }).compile()

      expect(read('app/components/surfaces/base_layout.yml.js').split('\n')[0])
        .toBe('// Written by scripts/registries.js from app/components/surfaces/base_layout.yml. Do not edit: edit that file.')
    })

    test('leaves a module that is already up to date untouched', () => {
      write('base_layout.yml', LAYOUT)
      const files = new TranslationFiles({ root })
      files.compile()
      write('base_layout.yml.js', `${read('base_layout.yml.js')}`)
      const before = readFileSync(join(root, 'base_layout.yml.js'))

      files.compile()

      expect(readFileSync(join(root, 'base_layout.yml.js'))).toEqual(before)
    })

    test('removes the modules compiled from files that are gone', () => {
      write('notice_row.yml', 'en:\n  read: Mark as read\n')
      const files = new TranslationFiles({ root })
      files.compile()
      rmSync(join(root, 'notice_row.yml'))

      files.compile()

      expect(existsSync(join(root, 'notice_row.yml.js'))).toBe(false)
    })

    test('refuses a file that breaks a rule of Translations, naming it', () => {
      write('app/components/section.yml', 'en:\n  title: Section\npt:\n  title: Seção\n')
      const compile = () => new TranslationFiles({ root }).compile()

      expect(compile).toThrow(TranslationFileError)
      expect(compile).toThrow(expect.objectContaining({ source: join('app', 'components', 'section.yml') }))
    })

    test('refuses an empty file, which has no English', () => {
      write('empty.yml', '')

      expect(() => new TranslationFiles({ root }).compile()).toThrow(TranslationFileError)
    })
  })

  describe('#watch', () => {
    test('compiles a translation file again when it changes', async () => {
      write('base_layout.yml', LAYOUT)
      const files = new TranslationFiles({ root })
      files.compile()
      const watcher = files.watch({ onError: (error) => { throw error } })

      try {
        await writeUntil('base_layout.yml', 'en:\n  disclaimer: Unofficial\n', () => read('base_layout.yml.js').includes('Unofficial'))
      } finally {
        watcher.close()
      }
    })

    test('tells onError when a file can\'t be compiled, and compiles it once it is fixed', async () => {
      write('base_layout.yml', LAYOUT)
      const files = new TranslationFiles({ root })
      files.compile()
      const errors = []
      const watcher = files.watch({ onError: (error) => errors.push(error) })

      try {
        await writeUntil('base_layout.yml', 'de:\n  disclaimer: Inoffiziell\n', () => errors.length > 0)
        expect(errors[0]).toBeInstanceOf(TranslationFileError)
        await writeUntil('base_layout.yml', 'en:\n  disclaimer: Unofficial\n', () => read('base_layout.yml.js').includes('Unofficial'))
      } finally {
        watcher.close()
      }
    })
  })
})
