import { BaseApi } from '../base_api/base_api.js'

/**
 * A document reached through the web app's API. Declared only: the next
 * tickets implement it (see `pending` in its contract suite).
 */
export class Document extends BaseApi.Document {
  static name = 'WebApi.Document'
}
