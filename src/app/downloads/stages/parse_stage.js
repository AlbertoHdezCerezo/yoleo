import { BaseStage } from '../../../lib/pipeline/index.js'

/** @typedef {import('../../../lib/transfer/index.js').TransferHost} TransferHost */
/** @typedef {import('../../../lib/transfer/index.js').HeldFile} HeldFile */
/** @typedef {import('../../../lib/files/index.js').ParsedFile} ParsedFile */

/** What the site sent when it answered with a page, often a sign-in page, or with nothing: not a document at all. */
export const NOT_DOCUMENT_FORMATS = ['html', 'empty']

/**
 * The second stage of a download: the transfer host tells what the held file
 * is from its bytes, and the stage refuses anything the reMarkable cannot
 * open (DL-3), a copy-protected book among them, or the configuration does
 * not accept (CO-4), before anything reaches the cloud. See
 * docs/design/downloads.md.
 *
 * It has no label: it is quick, and the UI keeps the fetch's "Getting the
 * document". The transfer host is given when the pipeline is built, with
 * `ParseStage.using`, as for the fetch stage.
 *
 * @example
 * const pipeline = new Pipeline({ stages: [FetchStage.using({ transfers }), ParseStage.using({ transfers })] })
 * // context { file, acceptedFormats } → { format }, 'pdf' or 'epub'
 */
export class ParseStage extends BaseStage {
  static {
    this.named('parse')
    this.fails('NOT_A_DOCUMENT', { retryable: true })
    this.fails('UNSUPPORTED_FORMAT', { retryable: false })
    this.fails('COPY_PROTECTED', { retryable: false })
    this.fails('FORMAT_NOT_ACCEPTED', { retryable: true })
  }

  /** @type {TransferHost} */
  #transfers

  /**
   * The stage class to give the pipeline: a ParseStage whose every instance
   * parses through `transfers`.
   *
   * @param {object} dependencies
   * @param {TransferHost} dependencies.transfers holds the files and parses them
   * @returns {typeof ParseStage}
   */
  static using ({ transfers }) {
    return class extends this {
      constructor () {
        super({ transfers })
      }
    }
  }

  /**
   * @param {object} dependencies
   * @param {TransferHost} dependencies.transfers holds the files and parses them
   */
  constructor ({ transfers }) {
    super()
    this.#transfers = transfers
  }

  /**
   * Has the transfer host parse the job's file, and validates that it can be
   * sent.
   *
   * @param {object} context
   * @param {HeldFile} context.file the file the fetch stage had the host hold
   * @param {string[] | null} context.acceptedFormats the formats the configuration accepts; null for all (CO-1)
   * @param {object} tools
   * @param {string} tools.jobId the job the file is held for
   * @returns {Promise<{ format: string }>} merged into the context for the send stage
   * @throws {import('../../../lib/pipeline/index.js').StageFailure} for one of the reasons declared above,
   *   with the detected format and the site's media type as details
   * @throws {unknown} anything else the host throws, unchanged: the pipeline makes it `INTERNAL`
   */
  async run ({ file, acceptedFormats }, { jobId }) {
    const parsed = await this.#transfers.parse(jobId)

    this.#validateFileIsADocument(parsed, file)
    this.#validateFormatIsSupported(parsed, file)
    this.#validateFileIsNotCopyProtected(parsed, file)
    this.#validateFormatIsAccepted(parsed, file, acceptedFormats)
    return { format: parsed.format }
  }

  // A page instead of the file, or nothing: after signing in on the site, Try again may work.
  #validateFileIsADocument (parsed, file) {
    if (!NOT_DOCUMENT_FORMATS.includes(parsed.format)) return

    throw this.#failureFor('NOT_A_DOCUMENT', parsed, file)
  }

  // Only PDF and EPUB open on the reMarkable (DL-3).
  #validateFormatIsSupported (parsed, file) {
    if (parsed.supported) return

    throw this.#failureFor('UNSUPPORTED_FORMAT', parsed, file)
  }

  // A book locked to a reader app (DRM) never opens on the reMarkable, whatever the configuration (DL-3).
  #validateFileIsNotCopyProtected (parsed, file) {
    if (!parsed.copyProtected) return

    throw this.#failureFor('COPY_PROTECTED', parsed, file)
  }

  // The configuration may accept fewer formats than the reMarkable opens (CO-4).
  #validateFormatIsAccepted (parsed, file, acceptedFormats) {
    if (acceptedFormats === null || acceptedFormats.includes(parsed.format)) return

    throw this.#failureFor('FORMAT_NOT_ACCEPTED', parsed, file)
  }

  /**
   * @param {string} reason
   * @param {ParsedFile} parsed
   * @param {HeldFile} file
   * @returns {import('../../../lib/pipeline/index.js').StageFailure} with the format the bytes show and the
   *   one the site claimed, so the user is told which format it was (DL-3); never the link (SE-5)
   */
  #failureFor (reason, parsed, file) {
    return this.failure(reason, { format: parsed.format, type: file.type })
  }
}
