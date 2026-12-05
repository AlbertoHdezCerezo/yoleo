import { DocumentLink } from '../../../src/lib/link_scraper/index.js'

const ATTRIBUTES = Object.freeze({
  url: 'https://example.com/papers/attention.pdf',
  format: 'pdf',
  text: 'Attention is all you need'
})

describe('DocumentLink', () => {
  describe('constructor', () => {
    it('keeps the url, format and text', () => {
      const link = new DocumentLink(ATTRIBUTES)

      expect([link.url, link.format, link.text]).toEqual([ATTRIBUTES.url, ATTRIBUTES.format, ATTRIBUTES.text])
    })
  })

  describe('#toObject', () => {
    it('returns a plain object with the url, format and text', () => {
      const object = new DocumentLink(ATTRIBUTES).toObject()

      expect(Object.getPrototypeOf(object)).toBe(Object.prototype)
      expect(object).toEqual(ATTRIBUTES)
    })

    it('survives a structured clone', () => {
      const object = new DocumentLink(ATTRIBUTES).toObject()

      expect(structuredClone(object)).toEqual(object)
    })
  })

  describe('.fromObject', () => {
    it('builds back the link toObject gave', () => {
      const link = DocumentLink.fromObject(new DocumentLink(ATTRIBUTES).toObject())

      expect(link).toBeInstanceOf(DocumentLink)
      expect(link).toEqual(new DocumentLink(ATTRIBUTES))
    })
  })
})
