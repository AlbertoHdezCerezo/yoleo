import { BaseApi } from '../base_api/base_api.js'
import { TRASH_ID } from './folder.js'

/** @typedef {import('./graphql/nodes/document_node.js').DocumentNode} DocumentNode */

/**
 * A document reached through the web app's API. Its actions are not
 * implemented yet (see `pending` in its contract suite).
 *
 * @example
 * const node = await graphqlClient.run(OperationsRegistry.DOCUMENT, { id })
 * const document = WebApi.Document.fromNode(node)
 * document.inTrash   // true when its parent is "trash"
 */
export class Document extends BaseApi.Document {
  static name = 'WebApi.Document'

  /**
   * The document the web API answered: in the trash when its parent is
   * `"trash"`, and then with `folderId` null, as `BaseApi` says.
   *
   * @param {DocumentNode} node
   * @returns {Document}
   */
  static fromNode ({ id, name, parentId }) {
    const inTrash = parentId === TRASH_ID
    return new Document({ id, name, folderId: inTrash ? null : parentId, inTrash })
  }
}
