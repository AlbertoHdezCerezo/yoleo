import { FormatParserDefinition } from '../../../src/lib/files/definition.js'

class PdfParser {}

describe('FormatParserDefinition', () => {
  describe('#owner', () => {
    test('is the format parser class the definition belongs to', () => {
      expect(new FormatParserDefinition(PdfParser).owner).toBe(PdfParser)
    })
  })

  describe('#format', () => {
    test('is null until a format is declared', () => {
      expect(new FormatParserDefinition(PdfParser).format).toBeNull()
    })
  })

  describe('#declareFormat', () => {
    test('keeps the format', () => {
      const definition = new FormatParserDefinition(PdfParser)
      definition.declareFormat('pdf')

      expect(definition.format).toBe('pdf')
    })
  })

  describe('#copy', () => {
    test('starts with the format of the original, owned by the subclass', () => {
      class StrictPdfParser extends PdfParser {}
      const definition = new FormatParserDefinition(PdfParser)
      definition.declareFormat('pdf')
      const copy = definition.copy(StrictPdfParser)

      expect(copy.format).toBe('pdf')
      expect(copy.owner).toBe(StrictPdfParser)
    })

    test('changes the copy without changing the original', () => {
      const definition = new FormatParserDefinition(PdfParser)
      definition.declareFormat('pdf')
      definition.copy(class PdfaParser extends PdfParser {}).declareFormat('pdfa')

      expect(definition.format).toBe('pdf')
    })
  })
})
