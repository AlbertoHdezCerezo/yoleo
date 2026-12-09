/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { IDBFactory } from 'fake-indexeddb'
import { deserialize, serialize } from 'node:v8'

import { applicationContext, cleanUpApplicationContext, loadApplicationContext } from '../../.storybook/application_context.js'
import { contextOf } from '../../src/app/context/provided_context.js'
import { MockApplicationContext } from '../../src/app/context/mock/mock_application_context.js'
import { ScanManager } from '../../src/app/managers/pages/scan_manager.js'
import { ListManager } from '../../src/app/managers/configurations/list_manager.js'
import { Account } from '../../src/app/models/account.js'
import { Download } from '../../src/app/models/download.js'
import { BaseModel } from '../../src/lib/model/index.js'
import { StorageError } from '../../src/lib/storage/errors.js'

// jsdom has no structuredClone, which fake-indexeddb copies records with: the vault needs one
globalThis.structuredClone ??= value => deserialize(serialize(value))

// What a story renders: a container with a view in it.
const aStory = () => {
  const container = document.createElement('div')
  container.innerHTML = '<button>Download</button>'
  return container
}

/** Loads a story as Storybook does, then renders it through the decorator. */
async function render (applicationContextParameters) {
  const parameters = applicationContextParameters === undefined ? {} : { applicationContext: applicationContextParameters }
  const loaded = await loadApplicationContext({ parameters })
  const element = applicationContext(aStory, { loaded })
  return { loaded, element, context: contextOf(element.querySelector('button')) }
}

describe('Storybook application context', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory()
  })

  afterEach(() => {
    BaseModel.useDatabase(null)
    delete globalThis.indexedDB
  })

  describe('loadApplicationContext', () => {
    test("gives the story's views a MockApplicationContext, from the popup unless told otherwise", async () => {
      const { context } = await render()

      expect(context).toBeInstanceOf(MockApplicationContext)
      expect(context.sender).toBe('popup')
    })

    test('gives each story its own context and its own vault', async () => {
      const first = await render()
      const second = await render({ seed: (fixtures) => { fixtures.downloads = [] } })

      expect(first.context).not.toBe(second.context)
      expect(first.loaded.vault).not.toBe(second.loaded.vault)
      expect((await globalThis.indexedDB.databases()).length).toBe(2)
    })

    test('seeds the vault, so Configurations.List returns the seeded configurations and a Download comes back a Download', async () => {
      const { loaded } = await render()

      expect((await ListManager.call()).map(({ site }) => site)).toEqual([null, 'books.example', 'papers.example'])
      expect((await Download.search())[0]).toBeInstanceOf(Download)
      await loaded.vault.delete()
    })

    test("seeds what the story's seed changed, and runs its setUp, before the story renders", async () => {
      const setUp = jest.fn()

      const { context } = await render({ sender: 'manager', seed: (fixtures) => { fixtures.account = null }, setUp })

      expect(context.sender).toBe('manager')
      expect(setUp).toHaveBeenCalledWith(context)
      expect(await Account.current()).toBeNull()
    })
  })

  describe('calls', () => {
    const ownCall = ScanManager.call

    afterEach(() => {
      ScanManager.call = ownCall
    })

    test("replaces a page manager's call with the story's", async () => {
      const call = async () => []
      await render({ calls: () => new Map([[ScanManager, call]]) })

      expect(ScanManager.call).toBe(call)
    })

    test('gives the page manager its own call back once the story is gone', async () => {
      const { loaded } = await render({ calls: () => new Map([[ScanManager, async () => []]]) })

      await cleanUpApplicationContext({ loaded })()

      expect(ScanManager.call).toBe(ownCall)
    })

    test('leaves the call of a story loaded since in place', async () => {
      const first = await render({ calls: () => new Map([[ScanManager, async () => []]]) })
      const later = async () => []
      await render({ calls: () => new Map([[ScanManager, later]]) })

      await cleanUpApplicationContext({ loaded: first.loaded })()

      expect(ScanManager.call).toBe(later)
    })
  })

  describe('cleanUpApplicationContext', () => {
    test("deletes the story's vault and stops its scripts once the story is gone", async () => {
      const { loaded } = await render()
      const stop = jest.spyOn(loaded.applicationContext, 'stop')

      await cleanUpApplicationContext({ loaded })()

      expect(stop).toHaveBeenCalled()
      expect(await globalThis.indexedDB.databases()).toEqual([])
    })

    test("doesn't fail the story when its vault's delete waits on the story's last reads", async () => {
      const { loaded } = await render()
      jest.spyOn(loaded.vault, 'delete').mockRejectedValue(new StorageError('blocked'))

      await expect(cleanUpApplicationContext({ loaded })()).resolves.toBeUndefined()
    })

    test('fails on any other error', async () => {
      const { loaded } = await render()
      jest.spyOn(loaded.vault, 'delete').mockRejectedValue(new TypeError('a bug'))

      await expect(cleanUpApplicationContext({ loaded })()).rejects.toThrow(TypeError)
    })
  })
})
