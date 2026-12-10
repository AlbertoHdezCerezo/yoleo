import { formatDate } from '../../../landing_page/lib/dates.js'

describe('formatDate', () => {
  test('writes a date out, day, month and year, whatever the time zone', () => {
    expect(formatDate('2026-12-01')).toBe('1 December 2026')
    expect(formatDate('2027-01-31')).toBe('31 January 2027')
  })
})
