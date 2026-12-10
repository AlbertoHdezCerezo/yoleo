import { DateFormat, SizeFormat } from '../../../../src/lib/ui_framework/components/formats.js'

describe('SizeFormat', () => {
  describe('#format', () => {
    test.each([
      [1, '1 byte'],
      [512, '512 bytes'],
      [1_500, '1.5 kB'],
      [2_215_244, '2.2 MB'],
      [48_000_000, '48 MB'],
      [1_250_000_000, '1.3 GB']
    ])('writes %d bytes in the largest unit they reach: %s', (bytes, words) => {
      expect(new SizeFormat({ locale: 'en' }).format(bytes)).toBe(words)
    })

    test.each([
      [999_960, '1 MB'],
      [999_999_999, '1 GB']
    ])('writes %d bytes, which round to a thousand of a unit, in the next: %s', (bytes, words) => {
      expect(new SizeFormat({ locale: 'en' }).format(bytes)).toBe(words)
    })

    test('writes zero bytes in bytes', () => {
      expect(new SizeFormat({ locale: 'en' }).format(0)).toBe('0 bytes')
    })

    test('follows the language’s conventions (CU-1)', () => {
      expect(new SizeFormat({ locale: 'de' }).format(2_215_244)).toBe('2,2 MB')
    })
  })
})

describe('DateFormat', () => {
  describe('#format', () => {
    test('writes the day, in the language and the time zone given', () => {
      expect(new DateFormat({ locale: 'en-GB', timeZone: 'Europe/Madrid' }).format('2026-11-12T10:00:00.000Z')).toBe('12 November 2026')
    })

    test('takes the day of the time zone, not of UTC', () => {
      expect(new DateFormat({ locale: 'en-GB', timeZone: 'Pacific/Auckland' }).format('2026-11-12T20:00:00.000Z')).toBe('13 November 2026')
    })
  })
})
