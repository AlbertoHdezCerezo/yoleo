import { ScriptedCalls } from '../../../src/app/managers/scripted_calls.js'

// A page manager's shape: a class with a static call.
class SomeManager {
  static async call () { return 'own answer' }
}

class OtherManager {
  static async call () { return 'other own answer' }
}

const scripted = async () => 'scripted answer'

describe('ScriptedCalls', () => {
  describe('.replace', () => {
    test('makes each manager answer from the script', async () => {
      const calls = ScriptedCalls.replace(new Map([[SomeManager, scripted]]))

      expect(await SomeManager.call()).toBe('scripted answer')
      expect(await OtherManager.call()).toBe('other own answer')
      calls.restore()
    })
  })

  describe('#restore', () => {
    test('gives each manager its own call back', async () => {
      ScriptedCalls.replace(new Map([[SomeManager, scripted], [OtherManager, scripted]])).restore()

      expect(await SomeManager.call()).toBe('own answer')
      expect(await OtherManager.call()).toBe('other own answer')
    })

    test('leaves a manager replaced again since as it is', async () => {
      const first = ScriptedCalls.replace(new Map([[SomeManager, scripted]]))
      const again = async () => 'answer again'
      const second = ScriptedCalls.replace(new Map([[SomeManager, again]]))

      first.restore()
      expect(await SomeManager.call()).toBe('answer again')

      second.restore()
      expect(await SomeManager.call()).toBe('own answer')
    })
  })
})
