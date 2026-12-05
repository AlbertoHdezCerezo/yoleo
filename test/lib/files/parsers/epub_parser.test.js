import { EpubParser } from '../../../../src/lib/files/parsers/epub_parser.js'
import { ParsedFile } from '../../../../src/lib/files/parsed_file.js'
import { FIXTURES, fileFixture, fixtureHead } from '../../../support/files.js'

const { epub, ...others } = FIXTURES

describe('EpubParser', () => {
  describe('.matches', () => {
    test('matches an EPUB', async () => {
      expect(EpubParser.matches(await fixtureHead(epub))).toBe(true)
    })

    test.each(Object.values(others))('does not match %s', async (name) => {
      expect(EpubParser.matches(await fixtureHead(name))).toBe(false)
    })

    test('does not match a ZIP whose first entry only starts with mimetype', async () => {
      const head = await fixtureHead(epub)
      const renamed = new TextEncoder().encode('mimetypf')
      const entryNameAt = 30
      const notAnEpub = Uint8Array.from(head, (byte, index) => (
        index >= entryNameAt && index < entryNameAt + renamed.length ? renamed[index - entryNameAt] : byte
      ))

      expect(EpubParser.matches(notAnEpub)).toBe(false)
    })

    test('does not match the start of an EPUB cut before its mimetype', async () => {
      const head = await fixtureHead(epub)

      expect(EpubParser.matches(head.subarray(0, 40))).toBe(false)
    })
  })

  describe('#parse', () => {
    test('is a supported EPUB', async () => {
      const parsed = await new EpubParser().parse(await fileFixture(epub))

      expect(parsed).toBeInstanceOf(ParsedFile)
      expect(parsed.toObject()).toEqual({ format: 'epub', supported: true })
    })
  })
})
