import { GraphqlOperation } from '../operation.js'
import { UploadUrlNode } from '../nodes/upload_url_node.js'

/**
 * The first of an upload's three steps: input `{ contentType, contentLength }`,
 * answering where to PUT the file. The API refuses a size of 0 or over the
 * limit, but accepts any content type, `text/plain` included, so
 * `WebApi.Folder#upload` checks the file first.
 */
export class GenerateUploadUrlOperation extends GraphqlOperation {
  static {
    this.mutation('GenerateUploadUrl')
    this.endpoint('generateUploadUrl', { input: 'GenerateUploadUrlInput!' })
    this.variables(({ contentType, contentLength }) => ({ input: { contentType, contentLength } }))
    this.returns(UploadUrlNode)
  }
}
