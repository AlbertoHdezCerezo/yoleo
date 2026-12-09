import { EntryFile } from '../../../src/lib/registries/entry_file.js'

const entryFile = new EntryFile({ file: 'progress_bar_controller.js', suffix: '_controller.js' })

describe('EntryFile', () => {
  describe('#name', () => {
    test('is the file\'s name without the suffix, in PascalCase', () => {
      expect(entryFile.name).toBe('ProgressBar')
    })
  })

  describe('#className', () => {
    test('is the file\'s name without .js, in PascalCase: the class the file exports', () => {
      expect(entryFile.className).toBe('ProgressBarController')
    })
  })

  describe('#exportClauseFrom', () => {
    test('re-exports the class under its name, from its folder\'s index', () => {
      expect(entryFile.exportClauseFrom()).toBe("export { ProgressBarController as ProgressBar } from './progress_bar_controller.js'")
    })
  })
})
