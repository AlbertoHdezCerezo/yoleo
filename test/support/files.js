import { readFile } from 'node:fs/promises'
import { FileHead } from '../../src/lib/files/index.js'

const encoder = new TextEncoder()

/**
 * A file of `test/fixtures/files/`, held in memory as a download is.
 *
 * @param {string} name its file name (`'document.pdf'`)
 * @returns {Promise<Blob>}
 */
export const fileFixture = async (name) => new Blob([await readFile(new URL(`../fixtures/files/${name}`, import.meta.url))])

/**
 * A fixture's first bytes, as the kinds' `matches` receives them.
 *
 * @param {string} name its file name (`'document.pdf'`)
 * @returns {Promise<FileHead>}
 */
export const fixtureHead = async (name) => FileHead.of(await fileFixture(name))

/**
 * A file's first bytes, from bytes or ASCII text.
 *
 * @param {...(Uint8Array | string)} parts joined in order
 * @returns {FileHead}
 */
export const headOf = (...parts) => new FileHead(Uint8Array.from(parts.flatMap(part => [...(typeof part === 'string' ? encoder.encode(part) : part)])))

/**
 * A file of the given kind, for the specs of what reads a parsed file: its
 * bytes do not matter there.
 *
 * @param {typeof import('../../src/lib/files/index.js').BaseFile} Kind
 * @returns {import('../../src/lib/files/index.js').BaseFile}
 */
export const aFileOf = (Kind) => new Kind(new Blob())

/** Every fixture, by what it is. */
export const FIXTURES = {
  pdf: 'document.pdf',
  pdfWithLeadingJunk: 'document_with_leading_junk.pdf',
  epub: 'document.epub',
  html: 'page.html',
  zip: 'archive.zip',
  png: 'image.png',
  empty: 'empty'
}
