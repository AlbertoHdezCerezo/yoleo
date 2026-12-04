import { BaseApi } from '../base_api/base_api.js'
import { ProtocolError } from './errors.js'
import { TRASH_ID } from './folder.js'

/**
 * @typedef {object} GraphqlDocument a document as the web API answers it
 * @property {string} id
 * @property {string} name
 * @property {string | null} parentId its folder; null at the top level, `"trash"` in the trash
 */

/**
 * A document reached through the web app's API. Its actions are not
 * implemented yet (see `pending` in its contract suite).
 *
 * @example
 * const document = WebApi.Document.fromGraphql(data.document)
 * document.inTrash   // true when its parentId is "trash"
 */
export class Document extends BaseApi.Document {
  static name = 'WebApi.Document'

  /**
   * The document the web API answered: in the trash when its `parentId` is
   * `"trash"`, and then with `folderId` null, as `BaseApi` says.
   *
   * @param {GraphqlDocument} node the `document` of a `Document` answer
   * @returns {Document}
   * @throws {ProtocolError} when it has no id or no name
   */
  static fromGraphql ({ id, name, parentId }) {
    if (!id || !name) throw new ProtocolError(`graphql: a document without an id or a name (${id || 'no id'})`)

    const inTrash = parentId === TRASH_ID
    return new Document({ id, name, folderId: inTrash ? null : parentId, inTrash })
  }
}
