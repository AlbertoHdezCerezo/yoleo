/** `FileSystem#listFolders`, with every page. */
export const listFolders = {
  name: 'list-folders',
  async run ({ account }) {
    return { folders: await account.fileSystem.listFolders() }
  }
}
