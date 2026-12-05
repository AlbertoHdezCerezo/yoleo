import { bytesOf, hasBytesAt, includesBytes } from '../../../src/lib/files/bytes.js'

const head = bytesOf('xx%PDF-1.4')

describe('bytesOf', () => {
  test('is the bytes of ASCII text', () => {
    expect(bytesOf('PK\x03\x04')).toEqual(Uint8Array.of(0x50, 0x4b, 0x03, 0x04))
  })
})

describe('hasBytesAt', () => {
  test('is true when the bytes are at the start', () => {
    expect(hasBytesAt(head, bytesOf('xx%'))).toBe(true)
  })

  test('is true when the bytes are at the offset', () => {
    expect(hasBytesAt(head, bytesOf('%PDF-'), 2)).toBe(true)
  })

  test('is false when other bytes are there', () => {
    expect(hasBytesAt(head, bytesOf('%PDF-'))).toBe(false)
  })

  test('is false when the head ends before the bytes do', () => {
    expect(hasBytesAt(head, bytesOf('1.4.1'), 7)).toBe(false)
  })
})

describe('includesBytes', () => {
  test('is true when the bytes are anywhere in the head', () => {
    expect(includesBytes(head, bytesOf('%PDF-'))).toBe(true)
  })

  test('is false when they are not', () => {
    expect(includesBytes(head, bytesOf('%PDF-2'))).toBe(false)
  })
})
