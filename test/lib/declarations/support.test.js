import { duplicatesIn, propertyDescriptorOf } from '../../../src/lib/declarations/index.js'

class Parent {
  inherited () {}
  get computed () { throw new Error('read on the prototype') }
}

class Child extends Parent {
  own () {}
}

describe('propertyDescriptorOf', () => {
  test('finds a property of the object itself', () => {
    expect(propertyDescriptorOf(Child.prototype, 'own').value).toBe(Child.prototype.own)
  })

  test('finds a property up the prototype chain', () => {
    expect(propertyDescriptorOf(Child.prototype, 'inherited').value).toBe(Parent.prototype.inherited)
  })

  test('never reads a getter', () => {
    expect(typeof propertyDescriptorOf(Child.prototype, 'computed').get).toBe('function')
  })

  test('answers undefined for a property nowhere on the chain', () => {
    expect(propertyDescriptorOf(Child.prototype, 'missing')).toBeUndefined()
  })
})

describe('duplicatesIn', () => {
  test('answers each value that appears more than once, once', () => {
    expect(duplicatesIn(['id', 'name', 'id', 'status', 'id', 'name'])).toEqual(['id', 'name'])
  })

  test('answers nothing when every value is unique', () => {
    expect(duplicatesIn(['id', 'name'])).toEqual([])
  })
})
