import { listedFolder } from './waits.js'

/** A folder created in the workspace, then found among the library's folders. */
export const createFolder = {
  name: 'create-folder',
  async run ({ account, workspace }) {
    const folder = await workspace.createFolder('Recorded folder')
    return { folder, listed: await listedFolder(account.fileSystem, folder.id) }
  }
}
