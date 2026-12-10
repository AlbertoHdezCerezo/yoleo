import { RemarkableCloudConnection } from '../../utils/remarkable_cloud_connection.js'
import { BaseManager } from '../base_manager.js'

/**
 * Lists the folders in one folder of the reMarkable cloud, for the folder
 * picker (DL-5, UC7): the cloud lists every folder at once and knows only
 * each one's parent, so the picker asks for one level at a time, as it opens
 * it. It runs in the page and is called directly: it only asks the cloud,
 * with a connection of the page's own. Folder names and paths are never
 * logged nor stored (SE-5, SE-8): it lists them each time. See
 * docs/design/managers.md, "The Cloud and Folders managers".
 *
 * @example
 * const folders = await Managers.Folders.List.call({ parentId: null }) // the top level
 * folders.map(folder => folder.path) // ['/Books', '/Papers'], by name
 */
export class ListManager extends BaseManager {
  /**
   * @param {object} [options]
   * @param {string | null} [options.parentId] a folder's id; null, the default, for the top level
   * @param {RemarkableCloudConnection} [options.cloud] the page's own connection by default; a fake one in specs
   * @returns {Promise<import('../../../lib/remarkable_cloud/base_api/folder_tree.js').TreeFolder[]>} the folders in it, by name; none when
   *   no folder has that id
   * @throws {import('../../models/errors.js').NoAccountError} when no account is connected (DL-15)
   * @throws {import('../../../lib/remarkable_cloud/base_api/errors.js').CloudError} when the cloud cannot be
   *   read: `AccessLostError`, `NetworkError`; the picker says the folders can't be listed right now
   */
  async call ({ parentId = null, cloud = RemarkableCloudConnection.instantiate() } = {}) {
    const remarkableCloudAccount = await cloud.connectedRemarkableCloudAccount()
    return (await remarkableCloudAccount.fileSystem.folderTree()).childrenOf(parentId)
  }
}
