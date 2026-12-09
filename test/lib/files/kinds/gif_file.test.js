import { GifFile } from '../../../../src/lib/files/index.js'
import { FIXTURES, fixtureHead, headOf } from '../../../support/files.js'

describe('GifFile', () => {
  describe('.matches', () => {
    test.each(['GIF87a', 'GIF89a'])('matches a %s', (signature) => {
      expect(GifFile.matches(headOf(signature))).toBe(true)
    })

    test.each(Object.values(FIXTURES))('does not match %s', async (name) => {
      expect(GifFile.matches(await fixtureHead(name))).toBe(false)
    })

    test('does not match an unknown GIF version', () => {
      expect(GifFile.matches(headOf('GIF90a'))).toBe(false)
    })
  })
})
