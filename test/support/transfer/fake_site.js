/** The address the fake site serves its file at; specs check it never reaches a log or an error. */
export const FILE_LINK = 'https://site.example/private/report-fixture.pdf'

/**
 * A website serving one file, through a fake `fetch`: it answers with a
 * status, headers and a body sent one chunk per read, and can refuse to
 * connect, fail, stall after a chunk or send slowly. Every request is kept,
 * and the site says how many chunks it sent and whether the body was stopped.
 *
 * Like the browser's `fetch`, it rejects with the signal's reason when the
 * signal is already aborted, and errors the body with it when the signal is
 * aborted later.
 *
 * @example
 * const site = new FakeSite({ headers: { 'content-type': 'application/pdf' }, chunks: ['%PDF', '-1.7'], stallAfter: 1 })
 * await downloader.download(FILE_LINK)   // with new Downloader({ fetch: site.fetch, logger })
 * site.chunksSent   // 1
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
   */
  constructor ({ status = 200, headers = {}, chunks = [], unreachable = false, failAfter, stallAfter, delayMs = 0 } = {}) {
    this.status = status
    this.headers = headers
    this.chunks = chunks.map((chunk) => new TextEncoder().encode(chunk))
    this.unreachable = unreachable
    this.failAfter = failAfter
    this.stallAfter = stallAfter
    this.delayMs = delayMs
  }

  /** The fake `fetch`, bound to the site so it can be passed as is. */
  fetch = async (url, init) => {
    this.requests.push({ url, ...init })
    init.signal?.throwIfAborted()
    if (this.unreachable) throw new TypeError('Failed to fetch')

    return new Response(this.#body(init.signal), { status: this.status, headers: this.headers })
  }

  #body (signal) {
    // A high-water mark of 0 pulls a chunk only when it is read, so `chunksSent` counts reads.
    return new ReadableStream({
      start: (controller) => {
        signal?.addEventListener('abort', () => {
          this.stopped = true
          controller.error(signal.reason)
        }, { once: true })
      },
      pull: (controller) => this.#sendNextChunk(controller),
      cancel: () => { this.stopped = true }
    }, { highWaterMark: 0 })
  }

  async #sendNextChunk (controller) {
    if (this.chunksSent === this.stallAfter) return new Promise(() => {})
    if (this.chunksSent === this.failAfter) return controller.error(new TypeError('network error'))
    if (this.chunksSent === this.chunks.length) return controller.close()

    if (this.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, this.delayMs))
    controller.enqueue(this.chunks[this.chunksSent])
    this.chunksSent += 1
  }
}
