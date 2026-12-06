import { readBackUntil, uploadAndReadBack } from './waits.js'

/** `Document#trash`, then read back in the trash (DM-6). The recorder deletes it afterwards. */
export const trash = {
  name: 'trash',
  async run ({ account, workspace, files }) {
    const { found } = await uploadAndReadBack(workspace, account.fileSystem, files.pdf, 'Recorded PDF')
    const trashed = await found.trash()
    const readBack = await readBackUntil(account.fileSystem, trashed.id, (read) => read?.inTrash === true)
    return { trashed, readBack }
  }
}
