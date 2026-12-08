import { PartialDownload } from '../../../src/lib/transfer/index.js'

const LAST_MODIFIED = 'Mon, 07 Dec 2026 10:00:00 GMT'

// The first four bytes of a file, with the validators given.
const aPartial = ({ etag = null, lastModified = null } = {}) =>
  new PartialDownload({ bytes: new Blob(['%PDF'], { type: 'application/pdf' }), etag, lastModified })

describe('PartialDownload', () => {
  describe('constructor', () => {
    test('keeps the bytes and the site\'s validators, frozen', () => {
      const partial = aPartial({ etag: '"v1"', lastModified: LAST_MODIFIED })

      expect(partial).toMatchObject({ etag: '"v1"', lastModified: LAST_MODIFIED })
      expect(partial.bytes.type).toBe('application/pdf')
      expect(Object.isFrozen(partial)).toBe(true)
    })
  })

  describe('#size', () => {
    test('is the bytes fetched so far', () => {
      expect(aPartial().size).toBe(4)
    })
  })

  describe('#validator', () => {
    test.each([
      ['a strong ETag', { etag: '"v1"', lastModified: LAST_MODIFIED }, '"v1"'],
      ['Last-Modified without an ETag', { lastModified: LAST_MODIFIED }, LAST_MODIFIED],
      ['Last-Modified with a weak ETag', { etag: 'W/"v1"', lastModified: LAST_MODIFIED }, LAST_MODIFIED],
      ['null with only a weak ETag', { etag: 'W/"v1"' }, null],
      ['null with neither', {}, null]
    ])('is %s', (_, validators, validator) => {
      expect(aPartial(validators).validator).toBe(validator)
    })
  })
})
