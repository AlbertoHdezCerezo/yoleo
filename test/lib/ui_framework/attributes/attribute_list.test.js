import { AriaAttribute } from '../../../../src/lib/ui_framework/attributes/aria_attribute.js'
import { AttributeList } from '../../../../src/lib/ui_framework/attributes/attribute_list.js'
import { DataAttribute } from '../../../../src/lib/ui_framework/attributes/data_attribute.js'
import { HtmlAttribute } from '../../../../src/lib/ui_framework/attributes/html_attribute.js'

describe('AttributeList', () => {
  describe('constructor', () => {
    test('is empty by default', () => {
      expect([...new AttributeList()]).toEqual([])
    })

    test('keeps the attributes given, in order', () => {
      const attributes = [new HtmlAttribute('type', 'button'), new AriaAttribute('busy', true)]

      expect([...new AttributeList(attributes)]).toEqual(attributes)
    })
  })

  describe('#merge', () => {
    const base = new AttributeList([new HtmlAttribute('type', 'button'), new AriaAttribute('describedby', 'hint')])

    test('adds attributes after its own, so they win or join', () => {
      const merged = base.merge([new AriaAttribute('describedby', 'error'), new HtmlAttribute('type', null)])

      expect(merged.toObject()).toEqual({ type: null, 'aria-describedby': 'hint error' })
    })

    test('accepts another list', () => {
      expect(base.merge(new AttributeList([new HtmlAttribute('type', 'submit')])).toObject())
        .toEqual({ type: 'submit', 'aria-describedby': 'hint' })
    })

    test('returns a new list and leaves the original as it was', () => {
      const merged = base.merge([new HtmlAttribute('title', 'Go')])

      expect(merged).not.toBe(base)
      expect(base.toObject()).toEqual({ type: 'button', 'aria-describedby': 'hint' })
    })
  })

  describe('[Symbol.iterator]', () => {
    test('iterates the attributes in order', () => {
      const attributes = [new HtmlAttribute('type', 'button'), new DataAttribute('section', 'x')]

      expect([...new AttributeList(attributes)]).toEqual(attributes)
    })
  })

  describe('#toObject', () => {
    test('combines the attributes into one object, in order', () => {
      const list = new AttributeList([
        new HtmlAttribute('type', 'button'),
        new AriaAttribute('busy', false),
        new DataAttribute('section', 'downloads')
      ])

      expect(list.toObject()).toEqual({ type: 'button', 'aria-busy': 'false', 'data-section': 'downloads' })
      expect(Object.keys(list.toObject())).toEqual(['type', 'aria-busy', 'data-section'])
    })

    test('is empty for an empty list', () => {
      expect(new AttributeList().toObject()).toEqual({})
    })

    test('for the same name, the last attribute wins', () => {
      const list = new AttributeList([new HtmlAttribute('type', 'button'), new HtmlAttribute('type', 'submit')])

      expect(list.toObject()).toEqual({ type: 'submit' })
    })

    test('joins attributes that accept multiple values, each value once', () => {
      const list = new AttributeList([
        new AriaAttribute('describedby', 'hint'),
        new AriaAttribute('describedby', ['error', 'hint']),
        new AriaAttribute('describedby', 'counter')
      ])

      expect(list.toObject()).toEqual({ 'aria-describedby': 'hint error counter' })
    })

    test('a null value removes the attribute, joined values included', () => {
      const list = new AttributeList([
        new AriaAttribute('describedby', 'hint'),
        new AriaAttribute('describedby', null),
        new HtmlAttribute('hidden', true),
        new HtmlAttribute('hidden', false)
      ])

      expect(list.toObject()).toEqual({ 'aria-describedby': null, hidden: null })
    })

    test('values added after a removal start a new list', () => {
      const list = new AttributeList([
        new AriaAttribute('describedby', 'hint'),
        new AriaAttribute('describedby', null),
        new AriaAttribute('describedby', 'error')
      ])

      expect(list.toObject()).toEqual({ 'aria-describedby': 'error' })
    })
  })
})
