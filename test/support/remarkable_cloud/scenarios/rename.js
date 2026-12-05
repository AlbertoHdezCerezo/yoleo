import { readBackUntil, uploadAndReadBack } from './waits.js'

/** `Document#rename` on a document the scenario downloaded, then read back (DM-5). */
export const rename = {
  name: 'rename',
  async run ({ account, workspace, files }) {
    const { found } = await uploadAndReadBack(workspace, account.fileSystem, files.pdf, 'Recorded PDF')
    const renamed = await found.rename('Recorded PDF, renamed')
    const readBack = await readBackUntil(account.fileSystem, renamed.id, (read) => read?.name === renamed.name)
    return { renamed, readBack }
  }
}
