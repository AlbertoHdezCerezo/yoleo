import { JpegFile } from '../../../../src/lib/files/index.js'
import { FIXTURES, fixtureHead, headOf } from '../../../support/files.js'

describe('JpegFile', () => {
  describe('.matches', () => {
    test('matches a JPEG', () => {
      expect(JpegFile.matches(headOf(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0)))).toBe(true)
    })

    test.each(Object.values(FIXTURES))('does not match %s', async (name) => {
      expect(JpegFile.matches(await fixtureHead(name))).toBe(false)
    })
  })
})
