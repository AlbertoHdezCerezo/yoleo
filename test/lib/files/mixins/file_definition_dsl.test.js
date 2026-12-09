import { BaseFile } from '../../../../src/lib/files/index.js'

class BookFile extends BaseFile {
  static {
    this.format('book', { supported: true })
  }
}

describe('FileDefinitionDsl', () => {
  describe('.definition', () => {
    test('is kept per class', () => {
      expect(BookFile.definition).toBe(BookFile.definition)
      expect(BookFile.definition.owner).toBe(BookFile)
    })

    test("lets a subclass change its parent's without changing it", () => {
      class DraftFile extends BookFile {
        static { this.format('draft') }
      }

      expect(DraftFile.definition.format).toBe('draft')
      expect(DraftFile.definition.supported).toBe(false)
      expect(BookFile.definition.format).toBe('book')
      expect(BookFile.definition.supported).toBe(true)
    })
  })

  describe('.format', () => {
    test('declares the format and whether it is supported', () => {
      expect(BookFile.definition.format).toBe('book')
      expect(BookFile.definition.supported).toBe(true)
    })

    test('declares a format that is not supported unless told so', () => {
      class NoteFile extends BaseFile {
        static { this.format('note') }
      }

      expect(NoteFile.definition.supported).toBe(false)
    })
  })
})
