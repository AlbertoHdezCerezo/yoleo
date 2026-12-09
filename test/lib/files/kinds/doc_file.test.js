import { DocFile } from '../../../../src/lib/files/index.js'
import { FIXTURES, fixtureHead, headOf } from '../../../support/files.js'

describe('DocFile', () => {
  describe('.matches', () => {
    test('matches an old Word document', () => {
      expect(DocFile.matches(headOf(Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00)))).toBe(true)
    })

    test.each(Object.values(FIXTURES))('does not match %s', async (name) => {
      expect(DocFile.matches(await fixtureHead(name))).toBe(false)
    })
  })
})
