import { HtmlFile } from '../../../../src/lib/files/index.js'
import { FIXTURES, fixtureHead, headOf } from '../../../support/files.js'

const { html, ...others } = FIXTURES

describe('HtmlFile', () => {
  describe('.matches', () => {
    test('matches an HTML page', async () => {
      expect(HtmlFile.matches(await fixtureHead(html))).toBe(true)
    })

    test.each([
      ['with a doctype', headOf('<!DOCTYPE html>\n<html></html>')],
      ['starting with <html>, in capitals', headOf('<HTML><BODY></BODY></HTML>')],
      ['after whitespace and a byte-order mark', headOf(Uint8Array.of(0xef, 0xbb, 0xbf), ' \n\t<!doctype html>')]
    ])('matches an HTML page %s', (_, head) => {
      expect(HtmlFile.matches(head)).toBe(true)
    })

    test.each(Object.values(others))('does not match %s', async (name) => {
      expect(HtmlFile.matches(await fixtureHead(name))).toBe(false)
    })

    test('does not match a text that only mentions HTML', () => {
      expect(HtmlFile.matches(headOf('About <html> tags'))).toBe(false)
    })

    test('does not match a page that starts after the first 512 bytes', () => {
      expect(HtmlFile.matches(headOf('x'.repeat(512), '<html>'))).toBe(false)
    })
  })
})
