import { uploadAndReadBack } from './waits.js'

/** `Document#delete` for good, then no longer found (DM-8). */
export const deleteDocument = {
  name: 'delete',
  async run ({ account, workspace, files }) {
    const { found } = await uploadAndReadBack(workspace, account.fileSystem, files.pdf, 'Recorded PDF')
    await found.delete()
    return { id: found.id, readBack: await account.fileSystem.findDocumentById(found.id) }
  }
}
