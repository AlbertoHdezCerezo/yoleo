import { RtfFile } from '../../../../src/lib/files/index.js'
import { FIXTURES, fixtureHead, headOf } from '../../../support/files.js'

describe('RtfFile', () => {
  describe('.matches', () => {
    test('matches an RTF document', () => {
      expect(RtfFile.matches(headOf('{\\rtf1\\ansi'))).toBe(true)
    })

    test.each(Object.values(FIXTURES))('does not match %s', async (name) => {
      expect(RtfFile.matches(await fixtureHead(name))).toBe(false)
    })
  })
})
