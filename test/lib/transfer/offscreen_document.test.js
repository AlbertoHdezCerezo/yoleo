/** @jest-environment node */
import { jest } from '@jest/globals'
import { OffscreenDocument } from '../../../src/lib/transfer/offscreen_document.js'
import { Logger, MemoryLogStore } from '../../../src/lib/logging/index.js'
import { FakeBrowser } from '../../support/browser/fake_runtime.js'
import { FakeOffscreen } from '../../support/browser/fake_offscreen.js'

const IDLE_MS = 30_000

// An OffscreenDocument in the background of a browser, and Chrome's `offscreen` it opens.
function aDocument () {
  const browser = new FakeBrowser()
  const offscreen = new FakeOffscreen(browser)
  const document = new OffscreenDocument({ offscreen, runtime: browser.background(), logger: new Logger({ store: new MemoryLogStore() }) })
  return { document, offscreen }
}

// A task that runs until `finish` is called.
function aRunningTask () {
  let finish
  const done = new Promise((resolve) => { finish = resolve })
  return { task: () => done, finish }
}

const nothing = async () => {}

describe('OffscreenDocument', () => {
  beforeEach(() => { jest.useFakeTimers({ doNotFake: ['queueMicrotask', 'nextTick', 'setImmediate'] }) })
  afterEach(() => { jest.useRealTimers() })

  describe('#use', () => {
    test('opens the document before the task runs, and resolves with what the task does', async () => {
      const { document, offscreen } = aDocument()

      const result = await document.use(async () => offscreen.document !== null)

      expect(result).toBe(true)
      expect(offscreen.creations).toEqual([{ url: 'pages/offscreen.html', reasons: ['BLOBS'], justification: expect.any(String) }])
    })

    test('creates the document once for two racing tasks', async () => {
      const { document, offscreen } = aDocument()

      await Promise.all([document.use(nothing), document.use(nothing)])

      expect(offscreen.created).toBe(1)
    })

    test('does not create the document when it is already open', async () => {
      const { document, offscreen } = aDocument()
      await offscreen.createDocument({ url: 'pages/offscreen.html', reasons: ['BLOBS'], justification: 'opened before' })

      await document.use(nothing)

      expect(offscreen.created).toBe(1)
    })

    test('creates the document again after it closed', async () => {
      const { document, offscreen } = aDocument()
      await document.use(nothing)
      await jest.advanceTimersByTimeAsync(IDLE_MS)

      await document.use(nothing)

      expect(offscreen.created).toBe(2)
      expect(offscreen.document).not.toBeNull()
    })

    test('closes the document 30 seconds after the last task, with no job held', async () => {
      const { document, offscreen } = aDocument()
      await document.use(nothing)

      await jest.advanceTimersByTimeAsync(IDLE_MS - 1)
      expect(offscreen.closed).toBe(0)
      await jest.advanceTimersByTimeAsync(1)

      expect(offscreen.closed).toBe(1)
    })

    test('keeps the document open while a task runs', async () => {
      const { document, offscreen } = aDocument()
      const { task, finish } = aRunningTask()
      const running = document.use(task)

      await jest.advanceTimersByTimeAsync(2 * IDLE_MS)
      expect(offscreen.closed).toBe(0)
      finish()
      await running
      await jest.advanceTimersByTimeAsync(IDLE_MS)

      expect(offscreen.closed).toBe(1)
    })

    test('waits 30 seconds again from each task', async () => {
      const { document, offscreen } = aDocument()
      await document.use(nothing)
      await jest.advanceTimersByTimeAsync(IDLE_MS / 2)

      await document.use(nothing)
      await jest.advanceTimersByTimeAsync(IDLE_MS / 2)

      expect(offscreen.closed).toBe(0)
    })
  })

  describe('#hold', () => {
    test('keeps the document open while the job is held', async () => {
      const { document, offscreen } = aDocument()
      await document.use(nothing)

      document.hold('job-1')
      await jest.advanceTimersByTimeAsync(2 * IDLE_MS)

      expect(offscreen.closed).toBe(0)
    })
  })

  describe('#release', () => {
    test('closes the document 30 seconds after the last job held is released', async () => {
      const { document, offscreen } = aDocument()
      await document.use(nothing)
      document.hold('job-1')
      document.hold('job-2')

      document.release('job-1')
      await jest.advanceTimersByTimeAsync(IDLE_MS)
      expect(offscreen.closed).toBe(0)
      document.release('job-2')
      await jest.advanceTimersByTimeAsync(IDLE_MS)

      expect(offscreen.closed).toBe(1)
    })
  })
})
