import { EventsApi } from '../../../../src/lib/remarkable_cloud/events_api/events_api.js'
import { within } from './waits.js'

/** How long the scenario waits for the listener to read the generation, and for the change. */
const LISTENING_TIMEOUT_MS = 30_000
const CHANGE_TIMEOUT_MS = 30_000

// Whether the request reads the library's generation: once it is answered, the stream is open.
const readsTheGeneration = ({ body } = {}) => typeof body === 'string' && JSON.parse(body).some(({ operationName }) => operationName === 'LibraryGeneration')

/**
 * `EventsApi.listen`: once the listener listens, the scenario creates a
 * folder in the workspace, and waits for the change naming it (DM-11).
 */
export const events = {
  name: 'events',
  async run ({ workspace, fetch, logger }) {
    let listening
    let changeArrived
    const listened = new Promise((resolve, reject) => { listening = { resolve, reject } })
    const changed = new Promise((resolve, reject) => { changeArrived = { resolve, reject } })
    // Both are awaited later, or not at all once one fails: an early failure is not an unhandled one.
    listened.catch(() => null)
    changed.catch(() => null)
    const changes = []
    let folderId = null

    const reportIfItNamesTheFolder = () => {
      const change = changes.find(({ changedIds }) => changedIds.includes(folderId))
      if (change) changeArrived.resolve(change)
    }
    const watchingFetch = async (url, init) => {
      const response = await fetch(url, init)
      if (readsTheGeneration(init)) listening.resolve()
      return response
    }

    const listener = await EventsApi.listen({
      logger,
      fetch: watchingFetch,
      onChange: (change) => {
        changes.push(change)
        reportIfItNamesTheFolder()
      },
      onError: (error) => {
        listening.reject(error)
        changeArrived.reject(error)
      }
    })

    try {
      await within(listened, LISTENING_TIMEOUT_MS, 'events: listening')
      const folder = await workspace.createFolder('Recorded events folder')
      folderId = folder.id
      reportIfItNamesTheFolder()
      return { folder, change: await within(changed, CHANGE_TIMEOUT_MS, 'events: the change') }
    } finally {
      await listener.close()
    }
  }
}
