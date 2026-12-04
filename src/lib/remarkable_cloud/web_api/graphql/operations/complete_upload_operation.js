import { GraphqlOperation } from '../operation.js'

/**
 * The last of an upload's three steps, once the file is in storage: input
 * `{ gcsPath, uploadToken, fileName, contentType, parentId }`, with
 * `parentId` `"root"` at the top level. It answers the new document's id, a
 * plain string; the document's name is `fileName` without its extension. The
 * API accepts a parent that does not exist, so `WebApi.Folder#upload` checks
 * the folder first.
 */
export class CompleteUploadOperation extends GraphqlOperation {
  static {
    this.mutation('CompleteUpload')
    this.endpoint('completeUpload', { input: 'CompleteUploadInput!' })
    this.variables(({ gcsPath, uploadToken, fileName, contentType, parentId }) => ({ input: { gcsPath, uploadToken, fileName, contentType, parentId } }))
    this.returns(String)
  }
}
