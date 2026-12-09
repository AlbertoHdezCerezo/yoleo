import { MobiFile } from '../../../../src/lib/files/index.js'
import { FIXTURES, fixtureHead, headOf } from '../../../support/files.js'

describe('MobiFile', () => {
  describe('.matches', () => {
    test('matches a MOBI book', () => {
      expect(MobiFile.matches(headOf(new Uint8Array(60), 'BOOKMOBI'))).toBe(true)
    })

    test.each(Object.values(FIXTURES))('does not match %s', async (name) => {
      expect(MobiFile.matches(await fixtureHead(name))).toBe(false)
    })

    test('does not match BOOKMOBI anywhere but at byte 60', () => {
      expect(MobiFile.matches(headOf('BOOKMOBI'))).toBe(false)
    })
  })
})
