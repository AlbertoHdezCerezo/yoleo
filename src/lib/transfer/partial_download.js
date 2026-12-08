/**
 * What a download had fetched when it was stopped: the bytes so far, and
 * the validators of the answer they came with, so the Downloader can ask the
 * site for the rest only if the file has not changed (`If-Range`). It never
 * leaves the transfer host. Frozen once created.
 *
 * @example
 * const partial = new PartialDownload({ bytes, etag: '"v1"', lastModified: null })
 * partial.size        // bytes.size
 * partial.validator   // '"v1"': what If-Range carries
 */
export class PartialDownload {
  /**
   * @param {object} fields
   * @param {Blob} fields.bytes the bytes fetched so far, with the site's `Content-Type` as their `type`
   * @param {string | null} fields.etag the answer's `ETag`; null when it had none
   * @param {string | null} fields.lastModified the answer's `Last-Modified`; null when it had none
   */
  constructor ({ bytes, etag, lastModified }) {
    /** @type {Blob} the bytes fetched so far */
    this.bytes = bytes
    /** @type {string | null} the answer's `ETag` */
    this.etag = etag
    /** @type {string | null} the answer's `Last-Modified` */
    this.lastModified = lastModified

    Object.freeze(this)
  }

  /** @type {number} the bytes fetched so far */
  get size () {
    return this.bytes.size
  }

  /**
   * What `If-Range` carries: the `ETag` when it is a strong one, otherwise
   * `Last-Modified`; null with neither, and then the file cannot be continued
   * safely. A site never matches a weak `ETag` in `If-Range`.
   *
   * @type {string | null}
   */
  get validator () {
    if (this.etag !== null && !this.etag.startsWith('W/')) return this.etag
    return this.lastModified
  }
}
