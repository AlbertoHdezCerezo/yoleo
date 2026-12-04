import { BaseApi } from '../base_api/base_api.js'
import { Account } from './account.js'
import { FileSystem } from './file_system.js'
import { Folder, FILE_SIZE_LIMIT } from './folder.js'
import { Document } from './document.js'
import {
  NetworkError,
  AccessLostError,
  ProtocolError,
  CloudRejectedError,
  FileTooLargeError,
  DocumentGoneError
} from './errors.js'
import { GraphqlClient } from './graphql/client.js'
import { HttpClient } from './http/client.js'
import { Session } from './session.js'

/** @typedef {import('../../logging/logger.js').Logger} Logger */

/**
 * The way into a reMarkable library through the API behind reMarkable's web
 * app (app.remarkable.com), signed in with the browser's web session. Its
 * classes and errors extend BaseApi's. See `docs/design/remarkable-cloud.md`,
 * "WebApi", and PROTOCOL.md, "Web API".
 *
 * There is no pairing code and no token: the user signs in at
 * my.remarkable.com once, the browser keeps that web session, and every
 * request carries it without YoLeo ever seeing it (SE-5). It lasts one hour,
 * and YoLeo renews it silently for as long as reMarkable's login remembers
 * the user (three days after the last use).
 *
 * @example
 * const account = await WebApi.connect({ logger })
 * account.fileSystem          // WebApi.FileSystem
 */
export class WebApi extends BaseApi {
  static name = 'WebApi'

  static Account = Account
  static FileSystem = FileSystem
  static Folder = Folder
  static Document = Document

  static NetworkError = NetworkError
  static AccessLostError = AccessLostError
  static ProtocolError = ProtocolError
  static CloudRejectedError = CloudRejectedError
  static FileTooLargeError = FileTooLargeError
  static DocumentGoneError = DocumentGoneError

  /** The largest file the cloud accepts, in bytes: 200 MiB (209,715,200). */
  static FILE_SIZE_LIMIT = FILE_SIZE_LIMIT

  /**
   * Connects to the account signed in to the web app in this browser. When
   * nobody is, it renews the web session once and asks again.
   *
   * @param {object} dependencies
   * @param {Logger} dependencies.logger
   * @param {typeof fetch} [dependencies.fetch] only for tests, to answer the
   *   requests; YoLeo never passes it, and the browser's own is used
   * @returns {Promise<Account>} the signed-in account
   * @throws {AccessLostError} with reason `'signed-out'` when nobody is signed
   *   in: the user signs in at my.remarkable.com
   * @throws {NetworkError} on no answer, a timeout or HTTP 5xx
   * @throws {ProtocolError} on an answer YoLeo does not understand
   */
  static async connect ({ logger, fetch = globalThis.fetch }) {
    const httpClient = new HttpClient({ logger, fetch })
    const session = new Session({ httpClient, logger })

    return Account.fetchSignedIn({ graphqlClient: new GraphqlClient({ httpClient, session, logger }), logger })
  }
}
