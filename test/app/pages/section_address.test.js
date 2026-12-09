/**
 * @jest-environment jsdom
 */
import { SectionAddress } from '../../../src/app/pages/section_address.js'

const goTo = (hash) => window.history.replaceState(null, '', hash === '' ? window.location.pathname : hash)

describe('SectionAddress', () => {
  afterEach(() => goTo(''))

  describe('.current', () => {
    test('is the page\'s hash', () => {
      goTo('#documents/d12')

      const address = SectionAddress.current()

      expect(address.section).toBe('documents')
      expect(address.currentItemId).toBe('d12')
    })
  })

  describe('.of', () => {
    test.each([
      [{ section: 'notices' }, '#notices'],
      [{ section: 'notices', currentItemId: '' }, '#notices'],
      [{ section: 'documents', currentItemId: 'd12' }, '#documents/d12']
    ])('%o is at %s', (options, hash) => {
      expect(SectionAddress.of(options).hash).toBe(hash)
    })
  })

  describe('#section', () => {
    test.each([
      ['#downloads', 'downloads'],
      ['#documents/d12', 'documents'],
      ['#elsewhere', 'elsewhere'],
      ['#', 'new-download'],
      ['', 'new-download']
    ])('at "%s" is %s', (hash, section) => {
      expect(new SectionAddress(hash).section).toBe(section)
    })
  })

  describe('#currentItemId', () => {
    test.each([
      ['#documents', ''],
      ['#documents/d12', 'd12'],
      ['#documents/folder/d12', 'folder/d12'],
      ['', '']
    ])('at "%s" is "%s"', (hash, currentItemId) => {
      expect(new SectionAddress(hash).currentItemId).toBe(currentItemId)
    })
  })

  describe('#isShownOn', () => {
    test.each([
      ['#downloads', 'popup', true],
      ['#configurations', 'sidePanel', true],
      ['', 'popup', true],
      ['#profile', 'popup', false],
      ['#pairing', 'sidePanel', false],
      ['#profile', 'manager', true],
      ['#pairing', 'manager', true],
      ['#notices', 'manager', true],
      ['#elsewhere', 'manager', false],
      ['#elsewhere', 'popup', false]
    ])('"%s" in the %s: %s', (hash, surface, shown) => {
      expect(new SectionAddress(hash).isShownOn(surface)).toBe(shown)
    })
  })

  describe('#sectionShownOn', () => {
    test.each([
      ['#notices', 'popup', 'notices'],
      ['#profile', 'manager', 'profile'],
      ['#profile', 'popup', 'new-download'],
      ['#elsewhere', 'manager', 'new-download']
    ])('"%s" in the %s opens %s', (hash, surface, section) => {
      expect(new SectionAddress(hash).sectionShownOn(surface)).toBe(section)
    })
  })

  describe('#visit', () => {
    test('takes the page there, as a new step in its history', () => {
      const steps = window.history.length

      SectionAddress.of({ section: 'documents', currentItemId: 'd12' }).visit()

      expect(window.location.hash).toBe('#documents/d12')
      expect(window.history.length).toBe(steps + 1)
    })
  })

  describe('#replace', () => {
    test('takes the page there in place of where it is', () => {
      goTo('#notices')
      const steps = window.history.length

      SectionAddress.of({ section: 'pairing' }).replace()

      expect(window.location.hash).toBe('#pairing')
      expect(window.history.length).toBe(steps)
    })
  })
})
