import { EpubParser } from '../../../../src/lib/files/parsers/epub_parser.js'
import { ParsedFile } from '../../../../src/lib/files/parsed_file.js'
import { DocumentError } from '../../../../src/lib/files/errors.js'
import { FIXTURES, fileFixture, fixtureHead } from '../../../support/files.js'
import { storedZipOf } from '../../../support/zip.js'

const { epub, epubWithObfuscatedFonts, copyProtectedEpub, ...others } = FIXTURES

const CONTAINER = '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"/>'

// An EPUB made of the mimetype, the container and the given entries.
const epubWith = (...entries) => storedZipOf([['mimetype', 'application/epub+zip'], ['META-INF/container.xml', CONTAINER], ...entries])

// An encryption.xml encrypting one entry with each of the given algorithms.
const encryptionWith = (...algorithms) => `<?xml version="1.0"?>
<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#">
${algorithms.map((algorithm, index) => `  <enc:EncryptedData>
    <enc:EncryptionMethod Algorithm="${algorithm}"/>
    <enc:CipherData><enc:CipherReference URI="entry-${index}"/></enc:CipherData>
  </enc:EncryptedData>`).join('\n')}
</encryption>`

const IDPF_FONT_OBFUSCATION = 'http://www.idpf.org/2008/embedding'
const ADOBE_FONT_OBFUSCATION = 'http://ns.adobe.com/pdf/enc#RC'
const AES = 'http://www.w3.org/2001/04/xmlenc#aes128-cbc'

const parse = async (blob) => new EpubParser().parse(blob)

describe('EpubParser', () => {
  describe('.matches', () => {
    test.each([epub, epubWithObfuscatedFonts, copyProtectedEpub])('matches the EPUB %s', async (name) => {
      expect(EpubParser.matches(await fixtureHead(name))).toBe(true)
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
      const parsed = await parse(await fileFixture(epub))

      expect(parsed).toBeInstanceOf(ParsedFile)
      expect(parsed.toObject()).toEqual({ format: 'epub', supported: true, copyProtected: false })
    })

    test.each([
      ['a plain EPUB', epub],
      ['an EPUB whose fonts are obfuscated, and nothing else encrypted', epubWithObfuscatedFonts]
    ])('is not copy-protected for %s', async (_, name) => {
      expect((await parse(await fileFixture(name))).copyProtected).toBe(false)
    })

    test('is copy-protected, and still a supported EPUB, for an EPUB marked as Adobe-protected', async () => {
      const parsed = await parse(await fileFixture(copyProtectedEpub))

      expect(parsed.toObject()).toEqual({ format: 'epub', supported: true, copyProtected: true })
    })

    test.each([
      ['Adobe ADEPT', 'META-INF/rights.xml'],
      ['Apple FairPlay', 'META-INF/sinf.xml'],
      ['Readium LCP', 'META-INF/license.lcpl']
    ])('is copy-protected for an EPUB carrying the %s licence, %s', async (_, licence) => {
      expect((await parse(epubWith([licence, '<licence-fixture/>']))).copyProtected).toBe(true)
    })

    test('is not copy-protected for an EPUB that obfuscates its fonts both ways', async () => {
      const blob = epubWith(['META-INF/encryption.xml', encryptionWith(IDPF_FONT_OBFUSCATION, ADOBE_FONT_OBFUSCATION)])

      expect((await parse(blob)).copyProtected).toBe(false)
    })

    test('is copy-protected for an EPUB that encrypts an entry with anything but font obfuscation', async () => {
      const blob = epubWith(['META-INF/encryption.xml', encryptionWith(IDPF_FONT_OBFUSCATION, AES)])

      expect((await parse(blob)).copyProtected).toBe(true)
    })

    test('reads the algorithm whatever the namespace prefix and quotes', async () => {
      const encryption = `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <EncryptedData xmlns="http://www.w3.org/2001/04/xmlenc#"><EncryptionMethod Algorithm='${AES}'/></EncryptedData>
</encryption>`

      expect((await parse(epubWith(['META-INF/encryption.xml', encryption]))).copyProtected).toBe(true)
    })

    test('throws a DocumentError for an EPUB whose ZIP cannot be read', async () => {
      const head = await fixtureHead(epub)

      await expect(parse(new Blob([head.subarray(0, 60)]))).rejects.toThrow(DocumentError)
    })
  })
})
