import { readFile } from 'node:fs/promises'

/**
 * A file of `test/fixtures/files/`, held in memory as a download is.
 *
 * @param {string} name its file name (`'document.pdf'`)
 * @returns {Promise<Blob>}
 */
export const fileFixture = async (name) => new Blob([await readFile(new URL(`../fixtures/files/${name}`, import.meta.url))])

/**
 * A fixture's bytes, as the format parsers' `matches` receives a file's first
 * bytes: every fixture is smaller than what `FileParser` reads.
 *
 * @param {string} name its file name (`'document.pdf'`)
 * @returns {Promise<Uint8Array>}
 */
export const fixtureHead = async (name) => new Uint8Array(await readFile(new URL(`../fixtures/files/${name}`, import.meta.url)))

/** Every fixture, by what it is. */
export const FIXTURES = {
  pdf: 'document.pdf',
  pdfWithLeadingJunk: 'document_with_leading_junk.pdf',
  epub: 'document.epub',
  epubWithObfuscatedFonts: 'document_with_obfuscated_fonts.epub',
  copyProtectedEpub: 'document_copy_protected.epub',
  html: 'page.html',
  zip: 'archive.zip',
  png: 'image.png',
  empty: 'empty'
}
