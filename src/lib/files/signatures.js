import { bytesOf, hasBytesAt } from './bytes.js'

/** A file with no bytes at all. */
const EMPTY = 'empty'

/** A file none of the signatures below names. */
const UNKNOWN = 'unknown'

/** How many of the first bytes are read as text to find an HTML page's start. */
const HTML_WINDOW = 512

const HTML_STARTS = ['<!doctype html', '<html']

/** The Palm database type and creator of a MOBI book, which start at this offset. */
const MOBI_TYPE_OFFSET = 60

const decoder = new TextDecoder()

/**
 * A format YoLeo cannot send but can name, so that the user is told what the
 * file was (DL-3), and how its first bytes show it.
 */
class Signature {
  /**
   * @param {string} format its name (`'png'`)
   * @param {(head: Uint8Array) => boolean} matches whether a file's first bytes are this format
   */
  constructor (format, matches) {
    /** @type {string} */
    this.format = format
    /** @type {(head: Uint8Array) => boolean} */
    this.matches = matches
  }
}

/**
 * Whether `head` is the start of an HTML page: `<!DOCTYPE html` or `<html`,
 * in any case, after whitespace or a byte-order mark (which the decoder drops).
 *
 * @param {Uint8Array} head
 * @returns {boolean}
 */
const startsAnHtmlPage = (head) => {
  const text = decoder.decode(head.subarray(0, HTML_WINDOW)).trimStart().toLowerCase()
  return HTML_STARTS.some((start) => text.startsWith(start))
}

const startsWithAny = (head, signatures) => signatures.some((signature) => hasBytesAt(head, bytesOf(signature)))

// A format moves from here to a format parser (`parsers/`) when YoLeo learns to send it.
const SIGNATURES = [
  new Signature('html', startsAnHtmlPage),
  // a local file header, or the end of an archive with no entries
  new Signature('zip', (head) => startsWithAny(head, ['PK\x03\x04', 'PK\x05\x06'])),
  new Signature('png', (head) => hasBytesAt(head, Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))),
  new Signature('jpeg', (head) => hasBytesAt(head, Uint8Array.of(0xff, 0xd8, 0xff))),
  new Signature('gif', (head) => startsWithAny(head, ['GIF87a', 'GIF89a'])),
  new Signature('mobi', (head) => hasBytesAt(head, bytesOf('BOOKMOBI'), MOBI_TYPE_OFFSET)),
  // an OLE compound file, which is how Word wrote documents before .docx
  new Signature('doc', (head) => hasBytesAt(head, Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1))),
  new Signature('rtf', (head) => hasBytesAt(head, bytesOf('{\\rtf')))
]

/**
 * The name of the format of a file YoLeo cannot send, from its first bytes:
 * `'html'`, `'zip'`, `'png'`, `'jpeg'`, `'gif'`, `'mobi'`, `'doc'`, `'rtf'`,
 * `'empty'` when the file has no bytes, or `'unknown'`.
 *
 * @param {Uint8Array} head the file's first bytes
 * @returns {string}
 */
export function unsupportedFormatOf (head) {
  if (head.length === 0) return EMPTY
  return SIGNATURES.find((signature) => signature.matches(head))?.format ?? UNKNOWN
}
