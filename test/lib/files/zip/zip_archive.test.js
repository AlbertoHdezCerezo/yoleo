import { jest } from '@jest/globals'
import { DocumentError } from '../../../../src/lib/files/errors.js'
import { ZipArchive } from '../../../../src/lib/files/zip/zip_archive.js'
import { FIXTURES, fileFixture, fixtureHead } from '../../../support/files.js'
import { storedZipOf, withEndRecord } from '../../../support/zip.js'

const DEFLATED = 8
// A deflate block of the reserved type 3: no inflater accepts it.
const BROKEN_DEFLATE = Uint8Array.of(0xff, 0xff, 0xff, 0xff)
// A compression method no reader of YoLeo's knows: bzip2.
const BZIP2 = 12

const open = async (name) => ZipArchive.open(await fileFixture(name))

describe('ZipArchive', () => {
  describe('.open', () => {
    test('lists the entries of a ZIP', async () => {
      const archive = await open(FIXTURES.epub)

      expect(archive).toBeInstanceOf(ZipArchive)
      expect(archive.has('mimetype')).toBe(true)
      expect(archive.has('META-INF/container.xml')).toBe(true)
    })

    test('opens a ZIP with no entries', async () => {
      const archive = await ZipArchive.open(storedZipOf([]))

      expect(archive.has('mimetype')).toBe(false)
    })

    test('finds the end of an archive whose comment holds the end record\'s signature', async () => {
      const zip = await fixtureHead(FIXTURES.zip)
      const comment = new TextEncoder().encode('PK\x05\x06 is how a ZIP ends')
      const withComment = Uint8Array.from([...zip, ...comment])
      new DataView(withComment.buffer).setUint16(zip.length - 2, comment.length, true)

      const archive = await ZipArchive.open(new Blob([withComment]))

      expect(archive.has('notes.txt')).toBe(true)
    })

    test('reads only the end of the blob to list the entries', async () => {
      const blob = storedZipOf([['mimetype', 'application/epub+zip'], ['big.bin', new Uint8Array(8 * 1024 * 1024)]])
      const slices = []
      const slice = blob.slice.bind(blob)
      jest.spyOn(blob, 'slice').mockImplementation((...range) => {
        const part = slice(...range)
        slices.push(part.size)
        return part
      })
      jest.spyOn(blob, 'arrayBuffer')

      const archive = await ZipArchive.open(blob)

      expect(archive.has('big.bin')).toBe(true)
      expect(blob.arrayBuffer).not.toHaveBeenCalled()
      expect(slices).toHaveLength(2)
      slices.forEach((size) => expect(size).toBeLessThanOrEqual(64 * 1024 + 22))
    })

    describe('when the ZIP cannot be read', () => {
      test.each([
        ['an empty file', async () => new Blob([])],
        ['a file that is not a ZIP', async () => fileFixture(FIXTURES.html)],
        ['a ZIP cut before its end', async () => new Blob([(await fixtureHead(FIXTURES.epub)).subarray(0, -10)])],
        ['a ZIP whose central directory runs past its end record', async () => (
          withEndRecord(await fixtureHead(FIXTURES.zip), (end) => end.setUint32(16, end.getUint32(16, true) + 1, true))
        )],
        ['a ZIP whose central directory lists more entries than it holds', async () => (
          withEndRecord(await fixtureHead(FIXTURES.zip), (end) => {
            end.setUint16(8, 2, true)
            end.setUint16(10, 2, true)
          })
        )],
        ['a ZIP64 archive, by its entry count', async () => (
          withEndRecord(await fixtureHead(FIXTURES.zip), (end) => {
            end.setUint16(8, 0xffff, true)
            end.setUint16(10, 0xffff, true)
          })
        )],
        ['a ZIP64 archive, by its central directory offset', async () => (
          withEndRecord(await fixtureHead(FIXTURES.zip), (end) => end.setUint32(16, 0xffffffff, true))
        )],
        ['a ZIP64 archive, by its locator', async () => {
          const zip = await fixtureHead(FIXTURES.zip)
          const locator = new Uint8Array(20)
          new DataView(locator.buffer).setUint32(0, 0x07064b50, true)
          return new Blob([zip.subarray(0, -22), locator, zip.subarray(-22)])
        }],
        ['a ZIP64 archive, by an entry\'s size', async () => {
          const zip = await fixtureHead(FIXTURES.zip)
          const bytes = Uint8Array.from(zip)
          const view = new DataView(bytes.buffer)
          const directoryOffset = view.getUint32(bytes.length - 6, true)
          view.setUint32(directoryOffset + 24, 0xffffffff, true)
          return new Blob([bytes])
        }],
        ['an archive split over several files', async () => (
          withEndRecord(await fixtureHead(FIXTURES.zip), (end) => end.setUint16(4, 1, true))
        )]
      ])('throws a DocumentError for %s', async (_, blobOf) => {
        await expect(ZipArchive.open(await blobOf())).rejects.toThrow(DocumentError)
      })
    })
  })

  describe('#has', () => {
    test('is whether the archive has an entry at that path', async () => {
      const archive = await open(FIXTURES.copyProtectedEpub)

      expect(archive.has('META-INF/rights.xml')).toBe(true)
      expect(archive.has('META-INF/sinf.xml')).toBe(false)
      expect(archive.has('META-INF')).toBe(false)
    })
  })

  describe('#text', () => {
    test('reads a stored entry', async () => {
      expect(await (await open(FIXTURES.epub)).text('mimetype')).toBe('application/epub+zip')
      expect(await (await open(FIXTURES.zip)).text('notes.txt')).toBe('Not a book.\n')
    })

    test('inflates a compressed entry', async () => {
      const text = await (await open(FIXTURES.epubWithObfuscatedFonts)).text('META-INF/encryption.xml')

      expect(text).toContain('<enc:EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding"/>')
    })

    test('reads an entry past a large one', async () => {
      const archive = await ZipArchive.open(storedZipOf([['big.bin', new Uint8Array(1024 * 1024)], ['last.txt', 'the end']]))

      expect(await archive.text('last.txt')).toBe('the end')
    })

    describe('when the entry cannot be read', () => {
      test.each([
        ['an entry the archive does not have', storedZipOf([['a.txt', 'a']]), 'b.txt'],
        ['an entry that does not inflate', storedZipOf([['a.txt', BROKEN_DEFLATE, DEFLATED]]), 'a.txt'],
        ['an entry compressed with a method not read', storedZipOf([['a.txt', 'a', BZIP2]]), 'a.txt']
      ])('throws a DocumentError for %s', async (_, blob, name) => {
        await expect((await ZipArchive.open(blob)).text(name)).rejects.toThrow(DocumentError)
      })

      test('throws a DocumentError for an entry that inflates past the size it declares', async () => {
        const text = 'a'.repeat(64 * 1024)
        const deflated = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())
        // The helper declares the deflated bytes' own length as the entry's size, far less than they inflate to.
        const archive = await ZipArchive.open(storedZipOf([['bomb.txt', deflated, DEFLATED]]))

        await expect(archive.text('bomb.txt')).rejects.toThrow(DocumentError)
      })

      test('throws a DocumentError for an entry with no local file header where the directory says', async () => {
        const bytes = Uint8Array.from(await fixtureHead(FIXTURES.zip))
        bytes[0] = 0

        await expect((await ZipArchive.open(new Blob([bytes]))).text('notes.txt')).rejects.toThrow(DocumentError)
      })
    })
  })
})
