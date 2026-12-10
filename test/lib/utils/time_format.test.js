import { jest } from '@jest/globals'
import { TimeFormat } from '../../../src/lib/utils/time_format.js'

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
    test('gives the time alone, in the language\'s conventions and the time zone', () => {
      expect(new TimeFormat({ locale: 'en-GB', timeZone: 'UTC' }).clock('2026-11-27T16:20:00Z')).toBe('16:20')
      expect(new TimeFormat({ locale: 'en-US', timeZone: 'UTC' }).clock('2026-12-08T18:30:00Z')).toBe('6:30 PM')
      expect(new TimeFormat({ locale: 'en-GB', timeZone: 'Asia/Tokyo' }).clock('2026-12-07T23:30:00Z')).toBe('08:30')
    })
  })

  describe('#day', () => {
    test('names today and yesterday', () => {
      const times = new TimeFormat({ locale: 'en-GB', timeZone: 'UTC' })

      expect(times.day('2026-12-08T10:42:00Z')).toBe('Today')
      expect(times.day('2026-12-07T18:30:00Z')).toBe('Yesterday')
    })

    test('gives the weekday and the date before yesterday, without the year this year', () => {
      expect(new TimeFormat({ locale: 'en-GB', timeZone: 'UTC' }).day('2026-11-30T18:30:00Z')).toBe('Monday 30 November')
    })

    test('adds the year for a day of another year', () => {
      expect(new TimeFormat({ locale: 'en-GB', timeZone: 'UTC' }).day('2025-12-30T18:30:00Z')).toBe('Tuesday, 30 December 2025')
    })

    test('follows the language and the time zone', () => {
      expect(new TimeFormat({ locale: 'es', timeZone: 'UTC' }).day('2026-12-08T10:42:00Z')).toBe('Hoy')
      expect(new TimeFormat({ locale: 'en-US', timeZone: 'UTC' }).day('2026-11-30T18:30:00Z')).toBe('Monday, November 30')
      expect(new TimeFormat({ locale: 'en-GB', timeZone: 'Asia/Tokyo' }).day('2026-12-07T23:30:00Z')).toBe('Today')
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
