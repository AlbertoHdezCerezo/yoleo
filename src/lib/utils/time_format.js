const MS_PER_DAY = 24 * 60 * 60 * 1000
const DAYS_NAMED = 1

/**
 * How YoLeo shows a time, in the conventions of the user's language (CU-1)
 * and in the browser's time zone, or another one (CU-2): "Today, 10:42",
 * "Yesterday, 18:30", then the date and the time. The words for today and
 * yesterday come from `Intl.RelativeTimeFormat`, so they follow the
 * language too.
 *
 * @example
 * const times = new TimeFormat()
 * times.format('2026-12-08T10:42:00Z') // 'Today, 10:42 AM', on 8 December, in English
 * times.clock('2026-12-08T10:42:00Z')  // '10:42 AM'
 * times.day('2026-11-30T18:30:00Z')    // 'Monday, November 30', in American English
 * times.daysAgo('2026-12-07T18:30:00Z') // 1
 */
export class TimeFormat {
  /** @type {Intl.DateTimeFormat} */
  #time
  /** @type {Intl.DateTimeFormat} */
  #dateAndTime
  /** @type {Intl.DateTimeFormat} */
  #weekdayAndDate
  /** @type {Intl.DateTimeFormat} */
  #weekdayAndFullDate
  /** @type {Intl.DateTimeFormat} the calendar day, as numbers */
  #day
  /** @type {Intl.RelativeTimeFormat} */
  #relative
  /** @type {string|undefined} */
  #locale

  /**
   * @param {object} [options]
   * @param {string} [options.locale] a BCP 47 tag; the browser's language when left out
   * @param {string} [options.timeZone] an IANA zone; the browser's when left out
   */
  constructor ({ locale, timeZone } = {}) {
    this.#locale = locale
    this.#time = new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone })
    this.#dateAndTime = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone })
    this.#weekdayAndDate = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone })
    this.#weekdayAndFullDate = new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone })
    this.#day = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone })
    this.#relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  }

  /**
   * @param {string} at an ISO time
   * @returns {string} "Today, 10:42" and "Yesterday, 18:30"; before that, the date and the time
   */
  format (at) {
    const date = new Date(at)
    const days = this.daysAgo(at)
    if (days < 0 || days > DAYS_NAMED) return this.#dateAndTime.format(date)
    return `${this.#capitalized(this.#relative.format(-days, 'day'))}, ${this.#time.format(date)}`
  }

  /**
   * @param {string} at an ISO time
   * @returns {string} the time alone, "10:42": a timeline's entry, whose day its group heading says
   */
  clock (at) {
    return this.#time.format(new Date(at))
  }

  /**
   * @param {string} at an ISO time
   * @returns {string} its day, as a timeline's group heading says it: "Today", "Yesterday", then the weekday and the
   *   date, with the year when it isn't this one
   */
  day (at) {
    const date = new Date(at)
    const days = this.daysAgo(at)
    if (days >= 0 && days <= DAYS_NAMED) return this.#capitalized(this.#relative.format(-days, 'day'))
    return this.#yearOf(date) === this.#yearOf(new Date()) ? this.#weekdayAndDate.format(date) : this.#weekdayAndFullDate.format(date)
  }

  /**
   * @param {string} at an ISO time
   * @returns {number} the calendar days between that day and today, in the time zone: 0 today, 1 yesterday
   */
  daysAgo (at) {
    return Math.round((this.#dayOf(new Date()) - this.#dayOf(new Date(at))) / MS_PER_DAY)
  }

  /**
   * @param {Date} date
   * @returns {number} midnight UTC of the date's calendar day in the time zone, so days subtract whole
   */
  #dayOf (date) {
    const parts = Object.fromEntries(this.#day.formatToParts(date).map(({ type, value }) => [type, Number(value)]))
    return Date.UTC(parts.year, parts.month - 1, parts.day)
  }

  /**
   * @param {Date} date
   * @returns {number} its year in the time zone
   */
  #yearOf (date) {
    return Number(this.#day.formatToParts(date).find(({ type }) => type === 'year').value)
  }

  /**
   * @param {string} words
   * @returns {string} with its first letter upper case, in the language's rules
   */
  #capitalized (words) {
    return words.charAt(0).toLocaleUpperCase(this.#locale) + words.slice(1)
  }
}
