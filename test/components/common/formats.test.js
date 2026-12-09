import { jest } from '@jest/globals'
import { DurationFormat, SizeFormat, TimeFormat } from '../../../src/components/common/formats.js'

const NOW = '2026-12-08T12:00:00Z'

describe('TimeFormat', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: new Date(NOW) })
  })

  afterEach(() => {
    jest.useRealTimers()
  })

  describe('#format', () => {
    test('names today, with the time', () => {
      expect(new TimeFormat({ locale: 'en-GB', timeZone: 'UTC' }).format('2026-12-08T10:42:00Z')).toBe('Today, 10:42')
    })

    test('names yesterday, with the time', () => {
      expect(new TimeFormat({ locale: 'en-GB', timeZone: 'UTC' }).format('2026-12-07T18:30:00Z')).toBe('Yesterday, 18:30')
    })

    test('gives the date and the time before yesterday', () => {
      expect(new TimeFormat({ locale: 'en-GB', timeZone: 'UTC' }).format('2026-11-27T16:20:00Z')).toBe('27 Nov 2026, 16:20')
    })

    test('names a time later today as today, and gives the date and the time for a day still to come', () => {
      const times = new TimeFormat({ locale: 'en-GB', timeZone: 'UTC' })

      expect(times.format('2026-12-08T12:05:00Z')).toBe('Today, 12:05')
      expect(times.format('2026-12-09T00:10:00Z')).toBe('9 Dec 2026, 00:10')
    })

    test('follows the language: its words for today and its conventions for the time', () => {
      expect(new TimeFormat({ locale: 'es', timeZone: 'UTC' }).format('2026-12-08T10:42:00Z')).toBe('Hoy, 10:42')
      expect(new TimeFormat({ locale: 'en-US', timeZone: 'UTC' }).format('2026-12-08T18:30:00Z')).toBe('Today, 6:30 PM')
    })

    test('follows the time zone: late last night in UTC is today in Tokyo', () => {
      const at = '2026-12-07T23:30:00Z'

      expect(new TimeFormat({ locale: 'en-GB', timeZone: 'UTC' }).format(at)).toBe('Yesterday, 23:30')
      expect(new TimeFormat({ locale: 'en-GB', timeZone: 'Asia/Tokyo' }).format(at)).toBe('Today, 08:30')
    })
  })

  describe('#clock', () => {
    test('gives the time of day alone, in the language and the time zone', () => {
      expect(new TimeFormat({ locale: 'en-GB', timeZone: 'UTC' }).clock('2026-11-27T16:20:00Z')).toBe('16:20')
      expect(new TimeFormat({ locale: 'en-US', timeZone: 'Asia/Tokyo' }).clock('2026-12-08T09:20:00Z')).toBe('6:20 PM')
    })
  })

  describe('#preciseClock', () => {
    test('gives the time of day with its seconds', () => {
      expect(new TimeFormat({ locale: 'en-GB', timeZone: 'UTC' }).preciseClock('2026-12-08T10:42:31Z')).toBe('10:42:31')
    })
  })

  describe('#daysAgo', () => {
    test('counts calendar days in the time zone, not hours', () => {
      const times = new TimeFormat({ timeZone: 'UTC' })

      expect(times.daysAgo('2026-12-08T00:01:00Z')).toBe(0)
      expect(times.daysAgo('2026-12-07T23:59:00Z')).toBe(1)
      expect(times.daysAgo('2026-12-01T12:00:00Z')).toBe(7)
    })
  })
})

describe('DurationFormat', () => {
  describe('#format', () => {
    test('whole seconds under a minute, then whole minutes', () => {
      const durations = new DurationFormat({ locale: 'en' })

      expect(durations.format('2026-12-08T10:42:00Z', '2026-12-08T10:42:06.400Z')).toBe('6 sec')
      expect(durations.format('2026-12-08T10:42:00Z', '2026-12-08T10:44:10Z')).toBe('2 min')
    })
  })
})

describe('SizeFormat', () => {
  describe('#format', () => {
    test('megabytes with one decimal, kilobytes under a megabyte', () => {
      const sizes = new SizeFormat({ locale: 'en' })

      expect(sizes.format(4_800_000)).toBe('4.8 MB')
      expect(sizes.format(640_000)).toBe('640 kB')
    })

    test('switches to megabytes once the kilobytes round to a thousand', () => {
      const sizes = new SizeFormat({ locale: 'en' })

      expect(sizes.format(999_600)).toBe('1 MB')
      expect(sizes.format(999_400)).toBe('999 kB')
    })

    test('follows the language', () => {
      expect(new SizeFormat({ locale: 'es' }).format(4_800_000)).toBe('4,8 MB')
    })
  })

  describe('#amount', () => {
    test('the part in the total\'s unit, without it', () => {
      const sizes = new SizeFormat({ locale: 'en' })

      expect(sizes.amount(3_100_000, 4_800_000)).toBe('3.1')
      expect(sizes.amount(320_000, 640_000)).toBe('320')
    })
  })
})
