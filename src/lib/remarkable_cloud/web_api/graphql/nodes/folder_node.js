import { BaseNode } from './base_node.js'

/**
 * A folder, as the web API answers it. Its `parentId` is as the API sends
 * it: null at the top level in reads, `"root"` in `CreateFolder`'s answer,
 * `"trash"` in the trash. What those mean is `WebApi.Folder`'s to say.
 *
 * @example
 * const node = await graphqlClient.run(OperationsRegistry.CREATE_FOLDER, { name, parentId })
 * node.id
 */
export class FolderNode extends BaseNode {
  static {
    this.typename('Folder')
    this.field('id', String)
    this.field('name', String)
    this.field('parentId', String, { nullable: true })
  }
}
