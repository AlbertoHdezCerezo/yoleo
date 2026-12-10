import { include } from '../../../src/lib/declarations/index.js'

describe('include', () => {
  test('makes the mixin\'s methods methods of the class\'s instances', () => {
    class Attempt {
      number = 2
      static { include(this, { label () { return `attempt ${this.number}` } }) }
    }

    expect(new Attempt().label()).toBe('attempt 2')
    expect(Attempt.label).toBeUndefined()
  })

  test('keeps a getter a getter, read on each access', () => {
    let reads = 0
    class Attempt {
      static { include(this, { get reads () { reads += 1; return reads } }) }
    }
    const attempt = new Attempt()

    expect([attempt.reads, attempt.reads]).toEqual([1, 2])
  })

  test('calls the mixin\'s included with the class, and does not copy it', () => {
    const including = []
    const Mixin = { included (model) { including.push([this, model]) } }
    class Attempt {
      static { include(this, Mixin) }
    }

    expect(including).toEqual([[Mixin, Attempt]])
    expect(new Attempt().included).toBeUndefined()
  })

  test('lets a subclass inherit the members', () => {
    class Attempt {
      static { include(this, { label () { return 'an attempt' } }) }
    }
    class RetriedAttempt extends Attempt {}

    expect(new RetriedAttempt().label()).toBe('an attempt')
  })
})
