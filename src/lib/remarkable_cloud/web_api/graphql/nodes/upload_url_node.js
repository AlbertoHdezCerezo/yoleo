import { BaseNode } from './base_node.js'

/**
 * Where to send a file, as `GenerateUploadUrl` answers it: the signed Google
 * Cloud Storage address to PUT the file to, valid 300 seconds for that exact
 * content type and size; and `gcsPath` and `uploadToken`, which
 * `CompleteUpload` takes back. The address and the token are secrets: never
 * logged, stored or put in an error (SE-5). The recorded answer has no
 * `__typename`, so its kind is not checked.
 *
 * @example
 * const { uploadUrl, gcsPath, uploadToken } = await graphqlClient.run(OperationsRegistry.GENERATE_UPLOAD_URL, { contentType, contentLength })
 */
export class UploadUrlNode extends BaseNode {
  static {
    this.field('uploadUrl', String)
    this.field('gcsPath', String)
    this.field('uploadToken', String)
  }
}
