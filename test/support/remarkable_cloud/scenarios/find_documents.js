import { readBackUntil, uploadAndReadBack } from './waits.js'

/** `FileSystem#findDocumentsByIds` after one document is renamed and another deleted (#60). */
export const findDocuments = {
  name: 'find-documents',
  async run ({ account, workspace, files }) {
    const { fileSystem } = account
    const { found: kept } = await uploadAndReadBack(workspace, fileSystem, files.pdf, 'Recorded PDF')
    const { found: deleted } = await uploadAndReadBack(workspace, fileSystem, files.epub, 'Recorded EPUB')
    const renamed = await kept.rename('Recorded PDF, renamed')
    await readBackUntil(fileSystem, renamed.id, (read) => read?.name === renamed.name)
    await deleted.delete()

    return { renamed, deleted, found: await fileSystem.findDocumentsByIds([renamed.id, deleted.id]) }
  }
}
