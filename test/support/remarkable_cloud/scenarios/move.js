import { readBackUntil, uploadAndReadBack } from './waits.js'

/** `Document#moveTo` a folder the scenario created, then read back (DM-3). */
export const move = {
  name: 'move',
  async run ({ account, workspace, files }) {
    const target = await workspace.createFolder('Recorded move target')
    const { found } = await uploadAndReadBack(workspace, account.fileSystem, files.pdf, 'Recorded PDF')
    const moved = await found.moveTo(target)
    const readBack = await readBackUntil(account.fileSystem, moved.id, (read) => read?.folderId === target.id)
    return { target, moved, readBack }
  }
}
