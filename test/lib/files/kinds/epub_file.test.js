import { FileHead, EpubFile } from '../../../../src/lib/files/index.js'
import { FIXTURES, fileFixture, fixtureHead, headOf } from '../../../support/files.js'

const { epub, ...others } = FIXTURES

// The fixture's bytes, so that a spec can change some of them.
const epubBytes = async () => new Uint8Array(await (await fileFixture(epub)).arrayBuffer())

describe('EpubFile', () => {
  describe('.matches', () => {
    test('matches an EPUB', async () => {
      expect(EpubFile.matches(await fixtureHead(epub))).toBe(true)
    })

    test.each(Object.values(others))('does not match %s', async (name) => {
      expect(EpubFile.matches(await fixtureHead(name))).toBe(false)
    })

    test('does not match a ZIP whose first entry only starts with mimetype', async () => {
      const bytes = await epubBytes()
      const renamed = new TextEncoder().encode('mimetypf')
      const entryNameAt = 30
      bytes.set(renamed, entryNameAt)

      expect(EpubFile.matches(new FileHead(bytes))).toBe(false)
    })

    test('does not match the start of an EPUB cut before its mimetype', async () => {
      expect(EpubFile.matches(new FileHead((await epubBytes()).subarray(0, 40)))).toBe(false)
    })

    test('does not match a ZIP with no entries', () => {
      expect(EpubFile.matches(headOf('PK\x05\x06'))).toBe(false)
    })
  })
})
