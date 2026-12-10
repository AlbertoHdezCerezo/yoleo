/** Bytes in each unit a size is shown in, largest first: decimal, as the reMarkable cloud and the browsers count. */
const SIZE_UNITS = Object.freeze([
  ['gigabyte', 1_000_000_000],
  ['megabyte', 1_000_000],
  ['kilobyte', 1_000],
  ['byte', 1]
])

/** Digits after the decimal point in a size: "2.2 MB". */
const SIZE_FRACTION_DIGITS = 1

/**
 * @param {number} value
 * @returns {number} as a size shows it, with SIZE_FRACTION_DIGITS digits
 */
const rounded = value => Math.round(value * 10 ** SIZE_FRACTION_DIGITS) / 10 ** SIZE_FRACTION_DIGITS

/** Bytes are written in full: English's short form is "512 byte". */
const unitDisplayOf = unit => unit === 'byte' ? 'long' : 'short'

/**
 * How YoLeo shows a file's size, in the conventions of the user's language
 * (CU-1): the largest unit it reaches, with one decimal at most.
 *
 * @example
 * const sizes = new SizeFormat({ locale: 'en' })
 * sizes.format(2_215_244) // '2.2 MB'
 * sizes.format(512)       // '512 bytes'
 */
export class SizeFormat {
  /** @type {Map<string, Intl.NumberFormat>} unit → its format */
  #formats

  /**
   * @param {object} [options]
   * @param {string} [options.locale] a BCP 47 tag; the browser's language when left out
   */
  constructor ({ locale } = {}) {
    this.#formats = new Map(SIZE_UNITS.map(([unit]) => [
      unit,
      new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: unitDisplayOf(unit), maximumFractionDigits: SIZE_FRACTION_DIGITS })
    ]))
  }

  /**
   * @param {number} bytes
   * @returns {string} in the largest unit it reaches
   */
  format (bytes) {
    const found = SIZE_UNITS.findIndex(([, size]) => bytes >= size)
    // nothing reached: under a byte, zero
    const reached = found === -1 ? SIZE_UNITS.length - 1 : found
    // a size that rounds to a thousand of its unit is written in the next: "1 MB", not "1,000 kB"
    const roundsUp = reached > 0 && rounded(bytes / SIZE_UNITS[reached][1]) >= 1000
    const [unit, size] = SIZE_UNITS[roundsUp ? reached - 1 : reached]
    return this.#formats.get(unit).format(bytes / size)
  }
}

/**
 * How YoLeo shows a day, in the conventions of the user's language (CU-1)
 * and in the browser's time zone: "12 November 2026".
 *
 * @example
 * new DateFormat({ locale: 'en-GB' }).format('2026-11-12T10:00:00.000Z') // '12 November 2026'
 */
export class DateFormat {
  /** @type {Intl.DateTimeFormat} */
  #date

  /**
   * @param {object} [options]
   * @param {string} [options.locale] a BCP 47 tag; the browser's language when left out
   * @param {string} [options.timeZone] an IANA zone; the browser's when left out
   */
  constructor ({ locale, timeZone } = {}) {
    this.#date = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone })
  }

  /**
   * @param {string} at an ISO time
   * @returns {string} its day, written out
   */
  format (at) {
    return this.#date.format(new Date(at))
  }
}
