/** The address the fake site serves its file at; specs check it never reaches a log or an error. */
export const FILE_LINK = 'https://site.example/private/report-fixture.pdf'

/**
 * A website serving one file, through a fake `fetch`: it answers with a
 * status, headers and a body sent one chunk per read, and can refuse to
 * connect, fail, stall after a chunk or send slowly. To a `Range` request it
 * answers as it is told: with the rest of the file (206, when `If-Range`
 * matches its `ETag` or `Last-Modified`, the whole file otherwise), with the
 * whole file (200), with 416, or with a 206 that starts elsewhere. Every
 * request is kept, and the site says how many chunks it sent and whether the
 * body was stopped.
 *
 * Like the browser's `fetch`, it rejects with the signal's reason when the
 * signal is already aborted, and errors the body with it when the signal is
 * aborted later.
 *
 * @example
 * const site = new FakeSite({ headers: { 'content-type': 'application/pdf' }, chunks: ['%PDF', '-1.7'], stallAfter: 1 })
 * await downloader.download(FILE_LINK)   // with new Downloader({ fetch: site.fetch, logger })
 * site.chunksSent   // 1
 *
 * const site = new FakeSite({ headers: { etag: '"v1"' }, chunks: ['%PDF', '-1.7'], toRange: 'rest' })
 * // a request with Range: bytes=4- and If-Range: "v1" gets 206, Content-Range: bytes 4-7/8, and '-1.7'
 */
export class FakeSite {
  /** @type {Array<{ url: string } & RequestInit>} every request, oldest first */
  requests = []
  /** @type {number} the chunks of the body read so far */
  chunksSent = 0
  /** @type {boolean} whether the body was stopped before its end: cancelled by its reader, or aborted with the request */
  stopped = false

  /**
   * @param {object} [answer]
   * @param {number} [answer.status] 200 unless given
   * @param {Record<string, string>} [answer.headers]
   * @param {string[]} [answer.chunks] the body, one string per chunk
   * @param {boolean} [answer.unreachable] whether `fetch` fails as with no connection
   * @param {number} [answer.failAfter] the body fails after this many chunks
   * @param {number} [answer.stallAfter] the body sends nothing more after this many chunks
   * @param {number} [answer.delayMs] each chunk comes this long after it is asked for
   * @param {'whole' | 'rest' | 'unsatisfiable' | 'elsewhere'} [answer.toRange] how it answers a
   *   `Range` request: with the whole file, as a site that does not allow continuing (the default);
   *   with the rest when `If-Range` matches; with 416; or with a 206 that starts one byte early
   */
  constructor ({ status = 200, headers = {}, chunks = [], unreachable = false, failAfter, stallAfter, delayMs = 0, toRange = 'whole' } = {}) {
    this.status = status
    this.headers = headers
    this.chunks = chunks.map((chunk) => new TextEncoder().encode(chunk))
    this.unreachable = unreachable
    this.failAfter = failAfter
    this.stallAfter = stallAfter
    this.delayMs = delayMs
    this.toRange = toRange
  }

  /** @type {number} the file's size, in bytes */
  get size () {
    return this.chunks.reduce((size, chunk) => size + chunk.byteLength, 0)
  }

  /** The fake `fetch`, bound to the site so it can be passed as is. */
  fetch = async (url, init) => {
    this.requests.push({ url, ...init })
    init.signal?.throwIfAborted()
    if (this.unreachable) throw new TypeError('Failed to fetch')

    const start = this.#rangeStartOf(new Headers(init.headers))
    if (start === null || this.toRange === 'whole') return new Response(this.#body(init.signal, [...this.chunks]), { status: this.status, headers: this.headers })
    if (this.toRange === 'unsatisfiable') return new Response(null, { status: 416, headers: { 'content-range': `bytes */${this.size}` } })

    const first = this.toRange === 'elsewhere' ? start - 1 : start
    const rest = this.#chunksFrom(first)
    const headers = {
      ...this.headers,
      'content-length': String(this.size - first),
      'content-range': `bytes ${first}-${this.size - 1}/${this.size}`
    }
    return new Response(this.#body(init.signal, rest), { status: 206, headers })
  }

  /** The first byte a request asks for, or null when it asks for the whole file: no Range, or an If-Range that does not match. */
  #rangeStartOf (headers) {
    const range = /^bytes=(\d+)-$/.exec(headers.get('range') ?? '')
    if (range === null) return null

    const ifRange = headers.get('if-range')
    const validators = [this.headers.etag, this.headers['last-modified']]
    if (ifRange !== null && !validators.includes(ifRange)) return null
    return Number(range[1])
  }

  /** The file's chunks from byte `start` on, the first one cut where the range starts. */
  #chunksFrom (start) {
    return this.chunks.reduce(({ offset, chunks }, chunk) => {
      const end = offset + chunk.byteLength
      if (end <= start) return { offset: end, chunks }
      return { offset: end, chunks: [...chunks, chunk.subarray(Math.max(start - offset, 0))] }
    }, { offset: 0, chunks: [] }).chunks
  }

  #body (signal, chunks) {
    // A high-water mark of 0 pulls a chunk only when it is read, so `chunksSent` counts reads.
    return new ReadableStream({
      start: (controller) => {
        signal?.addEventListener('abort', () => {
          this.stopped = true
          controller.error(signal.reason)
        }, { once: true })
      },
      pull: (controller) => this.#sendNextChunk(controller, chunks),
      cancel: () => { this.stopped = true }
    }, { highWaterMark: 0 })
  }

  async #sendNextChunk (controller, chunks) {
    if (this.chunksSent === this.stallAfter) return new Promise(() => {})
    if (this.chunksSent === this.failAfter) return controller.error(new TypeError('network error'))
    const next = chunks.shift()
    if (next === undefined) return controller.close()

    if (this.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, this.delayMs))
    controller.enqueue(next)
    this.chunksSent += 1
  }
}
