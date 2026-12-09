import { jest } from '@jest/globals'
import { BaseFormatParser } from '../../../src/lib/files/base_format_parser.js'
import { FileParser } from '../../../src/lib/files/file_parser.js'
import { ParsedFile } from '../../../src/lib/files/parsed_file.js'
import { EpubParser } from '../../../src/lib/files/parsers/epub_parser.js'
import { FIXTURES, fileFixture } from '../../support/files.js'

class AnythingParser extends BaseFormatParser {
  static {
    this.format('anything')
  }

  static matches () {
    return true
  }
}

const parse = async (name) => (await new FileParser().parse(await fileFixture(name))).toObject()

describe('FileParser', () => {
  describe('#parse', () => {
    test.each([
      [FIXTURES.pdf, 'pdf'],
      [FIXTURES.pdfWithLeadingJunk, 'pdf'],
      [FIXTURES.epub, 'epub']
    ])('hands %s to the format parser of its format, which supports it', async (name, format) => {
      expect(await parse(name)).toEqual({ format, supported: true, copyProtected: false })
    })

    test('tells a copy-protected EPUB, which is still supported', async () => {
      expect(await parse(FIXTURES.copyProtectedEpub)).toEqual({ format: 'epub', supported: true, copyProtected: true })
    })

    test('returns a ParsedFile', async () => {
      expect(await new FileParser().parse(await fileFixture(FIXTURES.pdf))).toBeInstanceOf(ParsedFile)
    })

    test.each([
      [FIXTURES.html, 'html'],
      [FIXTURES.zip, 'zip'],
      [FIXTURES.png, 'png'],
      [FIXTURES.empty, 'empty']
    ])('names the format of %s, which is not supported', async (name, format) => {
      expect(await parse(name)).toEqual({ format, supported: false, copyProtected: false })
    })

    test('names a file it does not recognise unknown, which is not supported', async () => {
      const parsed = await new FileParser().parse(new Blob(['Just a few words.']))

      expect(parsed.toObject()).toEqual({ format: 'unknown', supported: false, copyProtected: false })
    })

    test('reads only the start of a large file', async () => {
      const blob = new Blob(['%PDF-1.4\n', new Uint8Array(8 * 1024 * 1024)])
      const slices = []
      const slice = blob.slice.bind(blob)
      jest.spyOn(blob, 'slice').mockImplementation((...range) => {
        const part = slice(...range)
        slices.push(part.size)
        return part
      })
      jest.spyOn(blob, 'arrayBuffer')

      const parsed = await new FileParser().parse(blob)

      expect(parsed.format).toBe('pdf')
      expect(blob.arrayBuffer).not.toHaveBeenCalled()
      expect(slices).toEqual([4 * 1024])
    })

    test('asks the format parsers in order and uses the first that matches', async () => {
      const parser = new FileParser({ parsers: [EpubParser, AnythingParser] })

      expect((await parser.parse(await fileFixture(FIXTURES.epub))).format).toBe('epub')
      expect((await parser.parse(await fileFixture(FIXTURES.pdf))).toObject()).toEqual({ format: 'anything', supported: true, copyProtected: false })
    })

    test('uses only the format parsers it is given', async () => {
      const parser = new FileParser({ parsers: [EpubParser] })

      expect((await parser.parse(await fileFixture(FIXTURES.pdf))).supported).toBe(false)
    })
  })
})
