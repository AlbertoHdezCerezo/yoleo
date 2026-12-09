import { FileDefinition } from '../../../src/lib/files/definition.js'

class PdfFile {}

describe('FileDefinition', () => {
  describe('#owner', () => {
    test('is the kind of file the definition belongs to', () => {
      expect(new FileDefinition(PdfFile).owner).toBe(PdfFile)
    })
  })

  describe('#format', () => {
    test('is null until a format is declared', () => {
      expect(new FileDefinition(PdfFile).format).toBeNull()
    })
  })

  describe('#supported', () => {
    test('is false until declared otherwise', () => {
      expect(new FileDefinition(PdfFile).supported).toBe(false)
    })
  })

  describe('#declareFormat', () => {
    test('keeps the format, not supported unless declared so', () => {
      const definition = new FileDefinition(PdfFile)
      definition.declareFormat('html')

      expect(definition.format).toBe('html')
      expect(definition.supported).toBe(false)
    })

    test('keeps whether it is supported', () => {
      const definition = new FileDefinition(PdfFile)
      definition.declareFormat('pdf', { supported: true })

      expect(definition.supported).toBe(true)
    })
  })

  describe('#copy', () => {
    test('starts with the format and support of the original, owned by the subclass', () => {
      class StrictPdfFile extends PdfFile {}
      const definition = new FileDefinition(PdfFile)
      definition.declareFormat('pdf', { supported: true })
      const copy = definition.copy(StrictPdfFile)

      expect(copy.format).toBe('pdf')
      expect(copy.supported).toBe(true)
      expect(copy.owner).toBe(StrictPdfFile)
    })

    test('changes the copy without changing the original', () => {
      const definition = new FileDefinition(PdfFile)
      definition.declareFormat('pdf', { supported: true })
      definition.copy(class PdfaFile extends PdfFile {}).declareFormat('pdfa')

      expect(definition.format).toBe('pdf')
      expect(definition.supported).toBe(true)
    })
  })
})
