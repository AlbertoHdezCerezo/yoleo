import { jest } from '@jest/globals'
import { FileHead } from '../../../src/lib/files/index.js'
import { headOf } from '../../support/files.js'

const head = headOf('xx%PDF-1.4')

describe('FileHead', () => {
  describe('.of', () => {
    test('holds the first 4 KiB of the blob, read once', async () => {
      const blob = new Blob(['%PDF-1.4\n', new Uint8Array(8 * 1024 * 1024)])
      const slices = []
      const slice = blob.slice.bind(blob)
      jest.spyOn(blob, 'slice').mockImplementation((...range) => {
        const part = slice(...range)
        slices.push(part.size)
        return part
      })
      jest.spyOn(blob, 'arrayBuffer')

      const fileHead = await FileHead.of(blob)

      expect(fileHead.startsWith('%PDF-')).toBe(true)
      expect(blob.arrayBuffer).not.toHaveBeenCalled()
      expect(slices).toEqual([4 * 1024])
    })

    test('holds all of a smaller blob', async () => {
      const fileHead = await FileHead.of(new Blob(['tiny']))

      expect(fileHead.text()).toBe('tiny')
    })
  })

  describe('#isEmpty', () => {
    test('is true for a file with no bytes', () => {
      expect(headOf().isEmpty).toBe(true)
    })

    test('is false for a file with bytes', () => {
      expect(head.isEmpty).toBe(false)
    })
  })

  describe('#startsWith', () => {
    test('is true when the text is at the start', () => {
      expect(head.startsWith('xx%')).toBe(true)
    })

    test('is true when the bytes are at the start', () => {
      expect(head.startsWith(Uint8Array.of(0x78, 0x78))).toBe(true)
    })

    test('is true when the text is at the offset', () => {
      expect(head.startsWith('%PDF-', { at: 2 })).toBe(true)
    })

    test('is false when other bytes are there', () => {
      expect(head.startsWith('%PDF-')).toBe(false)
    })

    test('is false when the head ends before the bytes do', () => {
      expect(head.startsWith('1.4.1', { at: 7 })).toBe(false)
    })
  })

  describe('#includes', () => {
    test('is true when the text is anywhere in the head', () => {
      expect(head.includes('%PDF-')).toBe(true)
    })

    test('is true when the bytes are anywhere in the head', () => {
      expect(head.includes(Uint8Array.of(0x25, 0x50))).toBe(true)
    })

    test('is false when they are not', () => {
      expect(head.includes('%PDF-2')).toBe(false)
    })

    test('is true when they end within the first bytes', () => {
      expect(head.includes('%PDF-', { within: 7 })).toBe(true)
    })

    test('is false when they end past the first bytes', () => {
      expect(head.includes('%PDF-', { within: 6 })).toBe(false)
    })
  })

  describe('#text', () => {
    test('is the head as text', () => {
      expect(head.text()).toBe('xx%PDF-1.4')
    })

    test('is the first bytes as text', () => {
      expect(head.text({ within: 2 })).toBe('xx')
    })

    test('drops a byte-order mark', () => {
      expect(headOf(Uint8Array.of(0xef, 0xbb, 0xbf), '<html>').text()).toBe('<html>')
    })
  })

  describe('#uint16At', () => {
    test('is the little-endian number at the offset', () => {
      expect(headOf(Uint8Array.of(0x00, 0x34, 0x12)).uint16At(1)).toBe(0x1234)
    })

    test('is 0 past the end of the head', () => {
      expect(head.uint16At(100)).toBe(0)
    })
  })
})
