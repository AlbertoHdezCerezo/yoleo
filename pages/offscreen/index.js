import { Downloader, TransferHost, Uploader } from '../../src/lib/transfer/index.js'
import { WebApi } from '../../src/lib/remarkable_cloud/web_api/web_api.js'
import { Logger, MemoryLogStore } from '../../src/lib/logging/index.js'

// Chrome's offscreen document (served at pages/offscreen.html): the transfer host, taking the background's commands.
const { runtime } = globalThis.chrome
const logger = new Logger({ store: new MemoryLogStore() })

new TransferHost({
  runtime,
  downloader: new Downloader({ fetch: globalThis.fetch, logger }),
  uploader: new Uploader({ logger }),
  connect: WebApi.connect,
  logger
}).listen()
