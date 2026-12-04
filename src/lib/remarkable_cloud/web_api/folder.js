import { BaseApi } from '../base_api/base_api.js'

/**
 * A folder reached through the web app's API. Declared only: the next tickets
 * implement it (see `pending` in its contract suite).
 */
export class Folder extends BaseApi.Folder {
  static name = 'WebApi.Folder'
}
