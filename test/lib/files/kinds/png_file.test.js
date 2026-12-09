import { PngFile } from '../../../../src/lib/files/index.js'
import { FIXTURES, fixtureHead, headOf } from '../../../support/files.js'

const { png, ...others } = FIXTURES

describe('PngFile', () => {
  describe('.matches', () => {
    test('matches a PNG', async () => {
      expect(PngFile.matches(await fixtureHead(png))).toBe(true)
    })

    test.each(Object.values(others))('does not match %s', async (name) => {
      expect(PngFile.matches(await fixtureHead(name))).toBe(false)
    })

    test('does not match the start of a PNG signature', () => {
      expect(PngFile.matches(headOf(Uint8Array.of(0x89, 0x50, 0x4e, 0x47)))).toBe(false)
    })
  })
})
