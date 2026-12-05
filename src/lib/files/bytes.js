const encoder = new TextEncoder()

/**
 * The bytes of a signature written as ASCII text (`'%PDF-'`, `'PK\x03\x04'`).
 *
 * @param {string} text ASCII only, so that each character is one byte
 * @returns {Uint8Array}
 */
export function bytesOf (text) {
  return encoder.encode(text)
}

/**
 * Whether `bytes` appear in `head` at `offset`. False when `head` ends before them.
 *
 * @param {Uint8Array} head the first bytes of a file
 * @param {Uint8Array} bytes
 * @param {number} [offset] where they start, from the beginning of `head`
 * @returns {boolean}
 */
export function hasBytesAt (head, bytes, offset = 0) {
  return offset + bytes.length <= head.length && bytes.every((byte, index) => head[offset + index] === byte)
}

/**
 * Whether `bytes` appear anywhere in `head`.
 *
 * @param {Uint8Array} head the first bytes of a file
 * @param {Uint8Array} bytes
 * @returns {boolean}
 */
export function includesBytes (head, bytes) {
  return head.some((_, offset) => hasBytesAt(head, bytes, offset))
}
