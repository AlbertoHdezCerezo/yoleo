import { BaseApi } from '../../../lib/remarkable_cloud/base_api/base_api.js'
import { CONNECTED, NO_ACCESS, NOT_CONNECTED } from '../../events/cloud/cloud_status_changed.js'
import { NoAccountError } from '../../models/errors.js'
import { RemarkableCloudConnection } from '../../utils/remarkable_cloud_connection.js'
import { BaseManager } from '../base_manager.js'

/**
 * Checks whether YoLeo reaches the reMarkable cloud, for the cloud's status
 * the surfaces' layouts show when a page opens and checks again when it is pressed
 * (UC45, PE-1). A lost access is recognised here too, and recorded on the
 * account by the `RemarkableCloudConnection` (PA-5). It runs in the page and is called
 * directly: it only asks the cloud, with a connection of the page's own. See
 * docs/design/managers.md, "The Cloud and Folders managers".
 *
 * @example
 * const state = await Managers.Cloud.ConnectivityCheck.call() // 'connected', 'notConnected' or 'noAccess'
 */
export class ConnectivityCheckManager extends BaseManager {
  /**
   * @param {object} [options]
   * @param {RemarkableCloudConnection} [options.cloud] the page's own connection by default; a fake one in specs
   * @returns {Promise<string>} `CONNECTED`, `NOT_CONNECTED` or `NO_ACCESS` (`cloud_status_changed.js`), the
   *   states CloudStatusIndicator shows
   * @throws {import('../../../lib/remarkable_cloud/base_api/errors.js').CloudError} any other error from the
   *   cloud, such as a `ProtocolError` (SH-8): the shell shows it as not connected
   */
  async call ({ cloud = RemarkableCloudConnection.instantiate() } = {}) {
    try {
      await cloud.checkConnectivity()
      return CONNECTED
    } catch (error) {
      if (error instanceof NoAccountError || error instanceof BaseApi.AccessLostError) return NO_ACCESS
      if (error instanceof BaseApi.NetworkError) return NOT_CONNECTED
      throw error
    }
  }
}
