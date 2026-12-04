import { GraphqlOperation } from '../operation.js'
import { LibraryGenerationNode } from '../nodes/library_generation_node.js'

/**
 * The library's generation, to tell whether anything changed since it was
 * last read. Input: `limit`, which the web app sends as 1: the generation
 * comes with a page of the `files` list, and no item of it is asked for.
 * Signed out, it answers `data: null` with an `UNAUTHENTICATED` error.
 */
export class LibraryGenerationOperation extends GraphqlOperation {
  static {
    this.query('LibraryGeneration')
    this.endpoint('files', { limit: 'Int!' })
    this.returns(LibraryGenerationNode)
  }
}
