import { uploadAndReadBack } from './waits.js'

/** `Folder#upload` of an EPUB into the workspace, then found by its id (DL-10). */
export const uploadEpub = {
  name: 'upload-epub',
  async run ({ account, workspace, files }) {
    return uploadAndReadBack(workspace, account.fileSystem, files.epub, 'Recorded EPUB')
  }
}
