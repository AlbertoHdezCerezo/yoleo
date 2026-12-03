import { Account } from './account.js'
import { FileSystem } from './file_system.js'
import { Folder } from './folder.js'
import { Document } from './document.js'
import {
  CloudError,
  NetworkError,
  AccessLostError,
  ProtocolError,
  CloudRejectedError,
  FileTooLargeError,
  DocumentGoneError,
  ArgumentError,
  NotImplementedError
} from './errors.js'

/**
 * The interface every way into a reMarkable library implements: its abstract
 * classes and its kinds of error. Each API is a namespace extending it in its
 * own folder (`WebApi` in `web_api/`, later `InternalApi` in `internal_api/`),
 * with its own subclass of every class and every error kind but
 * NotImplementedError. Callers only use what BaseApi declares, so they do not
 * care which API is underneath. See `docs/design/remarkable-cloud.md`.
 *
 * @example
 * class WebApi extends BaseApi {
 *   static Document = Document         // web_api/document.js, extends BaseApi.Document
 *   static NetworkError = NetworkError // web_api/errors.js, extends BaseApi.NetworkError
 * }
 */
export class BaseApi {
  static Account = Account
  static FileSystem = FileSystem
  static Folder = Folder
  static Document = Document

  static CloudError = CloudError
  static NetworkError = NetworkError
  static AccessLostError = AccessLostError
  static ProtocolError = ProtocolError
  static CloudRejectedError = CloudRejectedError
  static FileTooLargeError = FileTooLargeError
  static DocumentGoneError = DocumentGoneError
  static ArgumentError = ArgumentError
  static NotImplementedError = NotImplementedError
}
