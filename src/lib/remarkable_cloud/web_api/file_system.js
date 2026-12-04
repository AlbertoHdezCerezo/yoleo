import { BaseApi } from '../base_api/base_api.js'

/**
 * The library of an account reached through the web app's API. Declared only:
 * the next tickets implement it (see `pending` in its contract suite).
 */
export class FileSystem extends BaseApi.FileSystem {
  static name = 'WebApi.FileSystem'
}
