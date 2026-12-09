const MS_PER_SECOND = 1000
const SECONDS_PER_MINUTE = 60
const MS_PER_DAY = 24 * 60 * 60 * MS_PER_SECOND
const DAYS_NAMED = 1
const KILOBYTE = 1000
const MEGABYTE = 1000 * KILOBYTE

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
 * times.daysAgo('2026-12-07T18:30:00Z') // 1
 */
export class TimeFormat {
  /** @type {Intl.DateTimeFormat} */
  #time
  /** @type {Intl.DateTimeFormat} with the seconds */
  #preciseTime
  /** @type {Intl.DateTimeFormat} */
  #dateAndTime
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
    this.#preciseTime = new Intl.DateTimeFormat(locale, { timeStyle: 'medium', timeZone })
    this.#dateAndTime = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone })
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
   * @returns {string} the time of day alone: "10:42"
   */
  clock (at) {
    return this.#time.format(new Date(at))
  }

  /**
   * @param {string} at an ISO time
   * @returns {string} the time of day with its seconds, for a log line: "10:42:31"
   */
  preciseClock (at) {
    return this.#preciseTime.format(new Date(at))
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
   * @param {string} words
   * @returns {string} with its first letter upper case, in the language's rules
   */
  #capitalized (words) {
    return words.charAt(0).toLocaleUpperCase(this.#locale) + words.slice(1)
  }
}

/**
 * How long something took, in the conventions of the user's language
 * (CU-1): whole seconds under a minute ("6 sec"), then whole minutes
 * ("2 min").
 *
 * @example
 * new DurationFormat().format('2026-12-08T10:42:00Z', '2026-12-08T10:42:06Z') // '6 sec', in English
 */
export class DurationFormat {
  /** @type {Intl.NumberFormat} */
  #seconds
  /** @type {Intl.NumberFormat} */
  #minutes

  /**
   * @param {object} [options]
   * @param {string} [options.locale] a BCP 47 tag; the browser's language when left out
   */
  constructor ({ locale } = {}) {
    this.#seconds = new Intl.NumberFormat(locale, { style: 'unit', unit: 'second', unitDisplay: 'short', maximumFractionDigits: 0 })
    this.#minutes = new Intl.NumberFormat(locale, { style: 'unit', unit: 'minute', unitDisplay: 'short', maximumFractionDigits: 0 })
  }

  /**
   * @param {string} from an ISO time
   * @param {string} to an ISO time, after it
   * @returns {string} the time between them
   */
  format (from, to) {
    const seconds = Math.round((Date.parse(to) - Date.parse(from)) / MS_PER_SECOND)
    if (seconds < SECONDS_PER_MINUTE) return this.#seconds.format(seconds)
    return this.#minutes.format(Math.round(seconds / SECONDS_PER_MINUTE))
  }
}

/**
 * A document's size, in the conventions of the user's language (CU-1):
 * megabytes with one decimal ("4.8 MB"), kilobytes under a megabyte
 * ("640 kB"). `amount` gives a part of a total in the total's unit, without
 * it, for "3.1 of 4.8 MB".
 *
 * @example
 * const sizes = new SizeFormat()
 * sizes.format(4_800_000)              // '4.8 MB'
 * sizes.amount(3_100_000, 4_800_000)   // '3.1'
 */
export class SizeFormat {
  /** @type {Intl.NumberFormat} */
  #megabytes
  /** @type {Intl.NumberFormat} */
  #kilobytes
  /** @type {Intl.NumberFormat} the megabytes' number alone */
  #megabytesAmount
  /** @type {Intl.NumberFormat} the kilobytes' number alone */
  #kilobytesAmount

  /**
   * @param {object} [options]
   * @param {string} [options.locale] a BCP 47 tag; the browser's language when left out
   */
  constructor ({ locale } = {}) {
    this.#megabytes = new Intl.NumberFormat(locale, { style: 'unit', unit: 'megabyte', maximumFractionDigits: 1 })
    this.#kilobytes = new Intl.NumberFormat(locale, { style: 'unit', unit: 'kilobyte', maximumFractionDigits: 0 })
    this.#megabytesAmount = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 })
    this.#kilobytesAmount = new Intl.NumberFormat(locale, { maximumFractionDigits: 0 })
  }

  /**
   * @param {number} bytes
   * @returns {string} the size with its unit
   */
  format (bytes) {
    return SizeFormat.#inMegabytes(bytes) ? this.#megabytes.format(bytes / MEGABYTE) : this.#kilobytes.format(bytes / KILOBYTE)
  }

  /**
   * @param {number} bytes a part of the total
   * @param {number} total
   * @returns {string} the part's number, in the unit `format(total)` uses
   */
  amount (bytes, total) {
    return SizeFormat.#inMegabytes(total) ? this.#megabytesAmount.format(bytes / MEGABYTE) : this.#kilobytesAmount.format(bytes / KILOBYTE)
  }

  /**
   * @param {number} bytes
   * @returns {boolean} whether they read in megabytes: decided once rounded, so 999.6 kB reads "1 MB", not "1,000 kB"
   */
  static #inMegabytes (bytes) {
    return Math.round(bytes / KILOBYTE) >= KILOBYTE
  }
}
