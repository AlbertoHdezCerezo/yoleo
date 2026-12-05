import { uploadAndReadBack } from './waits.js'

/** `Folder#upload` of a PDF into the workspace, then found by its id (DL-10). */
export const uploadPdf = {
  name: 'upload-pdf',
  async run ({ account, workspace, files }) {
    return uploadAndReadBack(workspace, account.fileSystem, files.pdf, 'Recorded PDF')
  }
}
