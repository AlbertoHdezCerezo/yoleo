import {
  BaseFile,
  DocFile,
  EmptyFile,
  EpubFile,
  FileHead,
  GifFile,
  HtmlFile,
  JpegFile,
  MobiFile,
  PdfFile,
  PngFile,
  RtfFile,
  UnknownFile
} from '../../../src/lib/files/index.js'
import { FIXTURES, fileFixture } from '../../support/files.js'

const PNG = Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00)
const JPEG = Uint8Array.of(0xff, 0xd8, 0xff, 0xe0)
const OLE = Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00)

describe('BaseFile', () => {
  describe('.from', () => {
    test.each([
      [FIXTURES.pdf, PdfFile],
      [FIXTURES.pdfWithLeadingJunk, PdfFile],
      [FIXTURES.epub, EpubFile],
      [FIXTURES.html, HtmlFile],
      [FIXTURES.png, PngFile],
      [FIXTURES.empty, EmptyFile],
      [FIXTURES.zip, UnknownFile]
    ])('is %s as the kind its bytes show', async (name, Kind) => {
      expect(await BaseFile.from(await fileFixture(name))).toBeInstanceOf(Kind)
    })

    test.each([
      ['a JPEG', [JPEG], JpegFile],
      ['a GIF', ['GIF89a'], GifFile],
      ['a MOBI book', [new Uint8Array(60), 'BOOKMOBI'], MobiFile],
      ['an old Word document', [OLE], DocFile],
      ['an RTF document', ['{\\rtf1\\ansi'], RtfFile],
      ['an HTML page in capitals', ['<HTML><BODY></BODY></HTML>'], HtmlFile],
      ['an image', [PNG], PngFile]
    ])('is %s as the kind its bytes show', async (_, parts, Kind) => {
      expect(await BaseFile.from(new Blob(parts))).toBeInstanceOf(Kind)
    })

    test('is an EmptyFile for a file with no bytes', async () => {
      const file = await BaseFile.from(new Blob([]))

      expect(file).toBeInstanceOf(EmptyFile)
      expect(file.toObject()).toEqual({ format: 'empty', supported: false })
    })

    test('is an UnknownFile for a file no kind recognises', async () => {
      const file = await BaseFile.from(new Blob(['Just a few words.']))

      expect(file).toBeInstanceOf(UnknownFile)
      expect(file.toObject()).toEqual({ format: 'unknown', supported: false })
    })

    test.each([
      ['a ZIP', 'PK\x03\x04\x14\x00'],
      ['an empty ZIP', 'PK\x05\x06']
    ])('is an UnknownFile for %s that is not an EPUB', async (_, bytes) => {
      expect((await BaseFile.from(new Blob([bytes]))).format).toBe('unknown')
    })

    test('is an EpubFile for an EPUB, a ZIP itself', async () => {
      const file = await BaseFile.from(await fileFixture(FIXTURES.epub))

      expect(file.toObject()).toEqual({ format: 'epub', supported: true })
    })

    test('is the first kind that matches', async () => {
      // A PDF header within the HTML window: the PDF comes first.
      expect(await BaseFile.from(new Blob(['<html>%PDF-1.4']))).toBeInstanceOf(PdfFile)
    })

    test('holds the blob', async () => {
      const blob = await fileFixture(FIXTURES.pdf)

      expect((await BaseFile.from(blob)).blob).toBe(blob)
    })
  })

  describe('.matches', () => {
    test.each([EmptyFile, UnknownFile])('never matches for %p, which has no signature of its own', (Kind) => {
      expect(Kind.matches(new FileHead(new Uint8Array(0)))).toBe(false)
      expect(Kind.matches(new FileHead(new TextEncoder().encode('%PDF-1.4')))).toBe(false)
    })
  })

  describe('.kinds', () => {
    test('are the kinds told apart by their first bytes, PDF and EPUB first', () => {
      expect(BaseFile.kinds).toEqual([PdfFile, EpubFile, HtmlFile, PngFile, JpegFile, GifFile, MobiFile, DocFile, RtfFile])
    })
  })

  describe('#blob', () => {
    test('is the file it was built with', () => {
      const blob = new Blob(['%PDF-1.4'])

      expect(new PdfFile(blob).blob).toBe(blob)
    })
  })

  describe('#format', () => {
    test("is the kind's declared format", () => {
      expect(new EpubFile(new Blob()).format).toBe('epub')
    })
  })

  describe('#supported', () => {
    test.each([PdfFile, EpubFile])('is true for %p', (Kind) => {
      expect(new Kind(new Blob()).supported).toBe(true)
    })

    test.each([HtmlFile, PngFile, JpegFile, GifFile, MobiFile, DocFile, RtfFile, EmptyFile, UnknownFile])('is false for %p', (Kind) => {
      expect(new Kind(new Blob()).supported).toBe(false)
    })
  })

  describe('#toObject', () => {
    test('is the format and whether it is supported, as plain data', () => {
      expect(new HtmlFile(new Blob()).toObject()).toEqual({ format: 'html', supported: false })
    })
  })
})
