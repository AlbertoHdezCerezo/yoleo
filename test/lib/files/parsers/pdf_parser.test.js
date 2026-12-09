import { PdfParser } from '../../../../src/lib/files/parsers/pdf_parser.js'
import { ParsedFile } from '../../../../src/lib/files/parsed_file.js'
import { FIXTURES, fileFixture, fixtureHead } from '../../../support/files.js'

const { pdf, pdfWithLeadingJunk, ...others } = FIXTURES
const encoder = new TextEncoder()

describe('PdfParser', () => {
  describe('.matches', () => {
    test.each([pdf, pdfWithLeadingJunk])('matches %s', async (name) => {
      expect(PdfParser.matches(await fixtureHead(name))).toBe(true)
    })

    test.each(Object.values(others))('does not match %s', async (name) => {
      expect(PdfParser.matches(await fixtureHead(name))).toBe(false)
    })

    test('does not match a header that starts after the first 1024 bytes', () => {
      const head = encoder.encode(`${' '.repeat(1024)}%PDF-1.4`)

      expect(PdfParser.matches(head)).toBe(false)
    })
  })

  describe('#parse', () => {
    test('is a supported PDF', async () => {
      const parsed = await new PdfParser().parse(await fileFixture(pdf))

      expect(parsed).toBeInstanceOf(ParsedFile)
      expect(parsed.toObject()).toEqual({ format: 'pdf', supported: true, copyProtected: false })
    })
  })
})
