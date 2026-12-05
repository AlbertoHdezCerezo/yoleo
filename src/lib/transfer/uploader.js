import { LOG_CONTEXT } from './log_context.js'

/** @typedef {import('../logging/logger.js').Logger} Logger */
/** @typedef {import('../remarkable_cloud/base_api/account.js').Account} Account */
/** @typedef {import('../remarkable_cloud/base_api/file_system.js').FileSystem} FileSystem */
/** @typedef {import('../remarkable_cloud/base_api/folder.js').Folder} Folder */
/** @typedef {import('../remarkable_cloud/base_api/document.js').Document} Document */

/**
 * How far sending a file has got.
 *
 * @typedef {object} UploadProgress
 * @property {number} done the bytes sent so far
 * @property {number} total the file's size
 */

const PATH_SEPARATOR = '/'

/**
 * Places a file held in memory on the reMarkable, in the folder at a path,
 * under a name, creating the levels of the path that are missing (DL-10). It
 * goes through the cloud library's BaseApi only, so it works with any API. It
 * knows nothing of stages: the send stage wraps it.
 *
 * It does not guard against two calls creating the same folder at once:
 * sending runs one at a time (PE-4), so a folder one call creates is there
 * for the next to find.
 *
 * The cloud library's errors pass through unchanged, each with its own
 * `retryable`. The folder path and the document's name are the user's: they
 * are sent, never logged (SE-5).
 *
 * @example
 * const uploader = new Uploader({ logger })
 * const document = await uploader.upload(blob, {
 *   account,
 *   folderPath: '/YoLeo/Papers',
 *   name: 'Attention is all you need',
 *   onProgress: ({ done, total }) => showProgress(done, total)
 * })
 */
export class Uploader {
  /** @type {Logger} */
  #logger

  /**
   * @param {object} dependencies
   * @param {Logger} dependencies.logger
   */
  constructor ({ logger }) {
    this.#logger = logger
  }

  /**
   * Sends `file` to the folder at `folderPath` as a new document named `name`,
   * creating first the levels of the path that are missing.
   *
   * @param {Blob} file the file, a PDF or EPUB
   * @param {object} options
   * @param {Account} options.account the account to send it to, already connected
   * @param {string} options.folderPath folder names from the top level,
   *   separated by `/` (`'/YoLeo/Papers'`); `'/'` is the top level; never logged
   * @param {string} options.name the document's name in the library; never logged
   * @param {(progress: UploadProgress) => void} [options.onProgress] called as
   *   the file is sent, ending with `done` equal to `total`
   * @returns {Promise<Document>} the new document
   * @throws {import('../remarkable_cloud/base_api/errors.js').CloudError} the
   *   cloud library's error, unchanged, when finding or creating a folder or
   *   sending the file fails
   */
  async upload (file, { account, folderPath, name, onProgress = () => {} }) {
    const startedAt = Date.now()
    const names = folderPath.split(PATH_SEPARATOR).filter((folderName) => folderName !== '')
    const folder = await this.#folderAt(account.fileSystem, names)

    const document = await folder.upload(file, {
      name,
      onProgress: (fraction) => onProgress({ done: Math.round(fraction * file.size), total: file.size })
    })
    this.#logger.info(`sent ${file.size} bytes as document ${document.id} into ${folder.id} in ${Date.now() - startedAt} ms`, LOG_CONTEXT)
    return document
  }

  /**
   * The folder at the path made of `names`, found or created: when it is
   * missing, its parent is found or created first, so only the missing levels
   * are created, from the deepest one that exists. The top level is always
   * there.
   *
   * @param {FileSystem} fileSystem
   * @param {string[]} names
   * @returns {Promise<Folder>}
   */
  async #folderAt (fileSystem, names) {
    const found = await fileSystem.findFolderByPath(PATH_SEPARATOR + names.join(PATH_SEPARATOR))
    if (found) {
      this.#logger.info(`found folder ${found.id}`, LOG_CONTEXT)
      return found
    }

    const parent = await this.#folderAt(fileSystem, names.slice(0, -1))
    const created = await parent.createFolder(names.at(-1))
    this.#logger.info(`created folder ${created.id} inside ${parent.id}`, LOG_CONTEXT)
    return created
  }
}
