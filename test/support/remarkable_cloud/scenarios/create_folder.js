import { aFileSystemOfItsOwn, listedFolder } from './waits.js'

/**
 * A folder created in the workspace, then found among the folders the cloud
 * lists: through a file system of its own, as the account's lists the folder
 * it created at once.
 */
export const createFolder = {
  name: 'create-folder',
  async run ({ workspace, fetch, logger }) {
    const folder = await workspace.createFolder('Recorded folder')
    return { folder, listed: await listedFolder(aFileSystemOfItsOwn({ fetch, logger }), folder.id) }
  }
}
