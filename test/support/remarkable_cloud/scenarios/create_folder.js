/** A folder created in the workspace, then found among the library's folders. */
export const createFolder = {
  name: 'create-folder',
  async run ({ account, workspace }) {
    const folder = await workspace.createFolder('Recorded folder')
    const folders = await account.fileSystem.listFolders()
    return { folder, listed: folders.find(({ id }) => id === folder.id) ?? null }
  }
}
