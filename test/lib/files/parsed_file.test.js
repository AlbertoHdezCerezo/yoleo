import { ParsedFile } from '../../../src/lib/files/parsed_file.js'

describe('ParsedFile', () => {
  describe('constructor', () => {
    test('holds the format and whether it is supported, frozen', () => {
      const parsed = new ParsedFile({ format: 'html', supported: false })

      expect(parsed.format).toBe('html')
      expect(parsed.supported).toBe(false)
      expect(Object.isFrozen(parsed)).toBe(true)
    })
  })

  describe('#toObject', () => {
    test('is the parsed file as plain data', () => {
      expect(new ParsedFile({ format: 'pdf', supported: true }).toObject()).toEqual({ format: 'pdf', supported: true })
    })
  })

  describe('.fromObject', () => {
    test('reads back what #toObject wrote', () => {
      const object = new ParsedFile({ format: 'epub', supported: true }).toObject()
      const parsed = ParsedFile.fromObject(structuredClone(object))

      expect(parsed).toBeInstanceOf(ParsedFile)
      expect(parsed.toObject()).toEqual({ format: 'epub', supported: true })
    })
  })
})
