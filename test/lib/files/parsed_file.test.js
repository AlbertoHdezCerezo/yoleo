import { ParsedFile } from '../../../src/lib/files/parsed_file.js'

describe('ParsedFile', () => {
  describe('constructor', () => {
    test('holds the format, whether it is supported and whether it is copy-protected, frozen', () => {
      const parsed = new ParsedFile({ format: 'epub', supported: true, copyProtected: true })

      expect(parsed.format).toBe('epub')
      expect(parsed.supported).toBe(true)
      expect(parsed.copyProtected).toBe(true)
      expect(Object.isFrozen(parsed)).toBe(true)
    })

    test('is not copy-protected unless told so', () => {
      expect(new ParsedFile({ format: 'pdf', supported: true }).copyProtected).toBe(false)
    })
  })

  describe('#toObject', () => {
    test('is the parsed file as plain data', () => {
      expect(new ParsedFile({ format: 'pdf', supported: true }).toObject()).toEqual({ format: 'pdf', supported: true, copyProtected: false })
    })
  })

  describe('.fromObject', () => {
    test('reads back what #toObject wrote', () => {
      const object = new ParsedFile({ format: 'epub', supported: true, copyProtected: true }).toObject()
      const parsed = ParsedFile.fromObject(structuredClone(object))

      expect(parsed).toBeInstanceOf(ParsedFile)
      expect(parsed.toObject()).toEqual({ format: 'epub', supported: true, copyProtected: true })
    })
  })
})
