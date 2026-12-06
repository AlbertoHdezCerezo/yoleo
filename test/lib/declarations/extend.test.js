import { extend } from '../../../src/lib/declarations/index.js'

describe('extend', () => {
  test('makes the mixin\'s methods static methods of the class', () => {
    class Stage {
      static { extend(this, { named () { return `named ${this.name}` } }) }
    }

    expect(Stage.named()).toBe('named Stage')
  })

  test('keeps a getter a getter, read on each access', () => {
    let reads = 0
    class Stage {
      static { extend(this, { get definition () { reads += 1; return reads } }) }
    }

    expect([Stage.definition, Stage.definition]).toEqual([1, 2])
  })

  test('lets a subclass inherit the members', () => {
    class Stage {
      static { extend(this, { named () { return this.name } }) }
    }
    class CheckStage extends Stage {}

    expect(CheckStage.named()).toBe('CheckStage')
  })
})
