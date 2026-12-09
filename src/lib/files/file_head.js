/** How many of a file's first bytes are read to tell its kind: every signature YoLeo knows is within them. */
const HEAD_SIZE = 4 * 1024

const encoder = new TextEncoder()
const decoder = new TextDecoder()

/**
 * The first bytes of a file, which tell what kind of file it is (DL-3). It
 * reads them once from the blob, never the whole file, and answers the
 * questions the kinds' `matches` ask of them. Text is ASCII, so each
 * character is one byte (`'%PDF-'`, `'PK\x03\x04'`).
 *
 * @example
 * const head = await FileHead.of(blob)
 * head.startsWith('BOOKMOBI', { at: 60 })
 * head.includes('%PDF-', { within: 1024 })
 */
export class FileHead {
  /** @type {Uint8Array} */
  #bytes

  /**
   * Reads the blob's first 4 KiB.
   *
   * @param {Blob} blob the file, held in memory
   * @returns {Promise<FileHead>}
   */
  static async of (blob) {
    return new FileHead(new Uint8Array(await blob.slice(0, HEAD_SIZE).arrayBuffer()))
  }

  /**
   * @param {Uint8Array} bytes the file's first bytes
   */
  constructor (bytes) {
    this.#bytes = bytes
  }

  /** @returns {boolean} whether the file has no bytes at all */
  get isEmpty () {
    return this.#bytes.length === 0
  }

  /**
   * Whether the bytes appear at `at`. False when the head ends before they do.
   *
   * @param {Uint8Array | string} bytesOrText the bytes, or ASCII text
   * @param {object} [options]
   * @param {number} [options.at] where they start, from the beginning of the file
   * @returns {boolean}
   */
  startsWith (bytesOrText, { at = 0 } = {}) {
    return hasBytesAt(this.#bytes, bytesFrom(bytesOrText), at)
  }

  /**
   * Whether the bytes appear anywhere within the first `within` bytes.
   *
   * @param {Uint8Array | string} bytesOrText the bytes, or ASCII text
   * @param {object} [options]
   * @param {number} [options.within] how many of the first bytes to look in; all of the head when not given
   * @returns {boolean}
   */
  includes (bytesOrText, { within } = {}) {
    const bytes = bytesFrom(bytesOrText)
    const window = this.#bytes.subarray(0, within)
    return window.some((_, offset) => hasBytesAt(window, bytes, offset))
  }

  /**
   * The first `within` bytes as UTF-8 text, a byte-order mark dropped.
   *
   * @param {object} [options]
   * @param {number} [options.within] how many of the first bytes to read; all of the head when not given
   * @returns {string}
   */
  text ({ within } = {}) {
    return decoder.decode(this.#bytes.subarray(0, within))
  }

  /**
   * The little-endian 16-bit number at `offset`, as ZIP headers keep their numbers.
   *
   * @param {number} offset
   * @returns {number} 0 for the bytes past the end of the head
   */
  uint16At (offset) {
    return this.#bytes[offset] | (this.#bytes[offset + 1] << 8)
  }
}

/**
 * @param {Uint8Array | string} bytesOrText
 * @returns {Uint8Array}
 */
function bytesFrom (bytesOrText) {
  return typeof bytesOrText === 'string' ? encoder.encode(bytesOrText) : bytesOrText
}

/**
 * @param {Uint8Array} head
 * @param {Uint8Array} bytes
 * @param {number} offset
 * @returns {boolean}
 */
function hasBytesAt (head, bytes, offset) {
  return offset + bytes.length <= head.length && bytes.every((byte, index) => head[offset + index] === byte)
}
