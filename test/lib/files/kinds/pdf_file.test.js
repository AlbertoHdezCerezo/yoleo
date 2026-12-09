import { PdfFile } from '../../../../src/lib/files/index.js'
import { FIXTURES, fixtureHead, headOf } from '../../../support/files.js'

const { pdf, pdfWithLeadingJunk, ...others } = FIXTURES

describe('PdfFile', () => {
  describe('.matches', () => {
    test.each([pdf, pdfWithLeadingJunk])('matches %s', async (name) => {
      expect(PdfFile.matches(await fixtureHead(name))).toBe(true)
    })

    test.each(Object.values(others))('does not match %s', async (name) => {
      expect(PdfFile.matches(await fixtureHead(name))).toBe(false)
    })

    test('does not match a header that starts after the first 1024 bytes', () => {
      expect(PdfFile.matches(headOf(' '.repeat(1024), '%PDF-1.4'))).toBe(false)
    })
  })
})
