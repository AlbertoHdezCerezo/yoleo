import { BaseApi } from '../base_api/base_api.js'

/** @typedef {import('./graphql/nodes/document_node.js').DocumentNode} DocumentNode */

/**
 * A document reached through the web app's API. Its actions are not
 * implemented yet (see `pending` in its contract suite).
 *
 * @example
 * const node = await graphqlClient.run(OperationsRegistry.DOCUMENT, { id })
 * const document = WebApi.Document.fromNode(node)
 * document.inTrash
 */
export class Document extends BaseApi.Document {
  static name = 'WebApi.Document'

  /**
   * The document the web API answered: in the trash, and then with
   * `folderId` null, as `BaseApi` says, when its parent is the trash.
   *
   * @param {DocumentNode} node
   * @returns {Document}
   */
  static fromNode ({ id, name, folderId, inTrash }) {
    return new Document({ id, name, folderId, inTrash })
  }
}
