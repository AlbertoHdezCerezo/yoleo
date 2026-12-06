import { BaseFormatParser } from '../../../../src/lib/files/index.js'

class PdfParser extends BaseFormatParser {
  static {
    this.format('pdf')
  }
}

describe('FormatParserDefinitionDsl', () => {
  describe('.definition', () => {
    test('is kept per class', () => {
      expect(PdfParser.definition).toBe(PdfParser.definition)
      expect(PdfParser.definition.owner).toBe(PdfParser)
    })

    test("lets a subclass change its parent's without changing it", () => {
      class PdfaParser extends PdfParser {
        static { this.format('pdfa') }
      }

      expect(PdfaParser.definition.format).toBe('pdfa')
      expect(PdfParser.definition.format).toBe('pdf')
    })
  })

  describe('.format', () => {
    test('declares the format', () => {
      expect(PdfParser.definition.format).toBe('pdf')
    })
  })
})
