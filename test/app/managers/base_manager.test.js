import { BaseManager } from '../../../src/app/managers/base_manager.js'
import { NotImplementedError } from '../../../src/app/managers/errors.js'

class EchoManager extends BaseManager {
  async call (...args) {
    return { manager: this, args }
  }
}

describe('BaseManager', () => {
  describe('.call', () => {
    test("returns what a new instance's call returns, given the same arguments", async () => {
      const { manager, args } = await EchoManager.call('one', { two: 2 })

      expect(manager).toBeInstanceOf(EchoManager)
      expect(args).toEqual(['one', { two: 2 }])
    })

    test('builds a fresh instance for each run', async () => {
      const [first, second] = await Promise.all([EchoManager.call(), EchoManager.call()])

      expect(first.manager).not.toBe(second.manager)
    })
  })

  describe('#call', () => {
    test('throws a NotImplementedError when the manager does not define it', async () => {
      class EmptyManager extends BaseManager {}

      await expect(EmptyManager.call()).rejects.toBeInstanceOf(NotImplementedError)
    })
  })
})
