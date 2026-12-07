/**
 * @jest-environment jsdom
 */
import { ContextError } from '../../../src/app/context/errors.js'
import { contextOf, provideContext } from '../../../src/app/context/provided_context.js'

// Any object with sender, send and subscribe is a context: the lookup only hands it back.
const aContext = (sender) => ({ sender, send: async () => null, subscribe: () => () => {} })

describe('provideContext', () => {
  test('gives the context to the element and everything inside it', () => {
    const page = document.createElement('main')
    page.innerHTML = '<section><button></button></section>'
    const context = aContext('popup')

    provideContext(page, context)

    expect(contextOf(page)).toBe(context)
    expect(contextOf(page.querySelector('button'))).toBe(context)
  })
})

describe('contextOf', () => {
  test('returns the context of the nearest element that has one', () => {
    const page = document.createElement('main')
    page.innerHTML = '<section><button></button></section>'
    const outer = aContext('popup')
    const inner = aContext('sidePanel')
    provideContext(page, outer)
    provideContext(page.querySelector('section'), inner)

    expect(contextOf(page.querySelector('button'))).toBe(inner)
  })

  test('keeps two subtrees on their own contexts', () => {
    const docs = document.createElement('div')
    docs.innerHTML = '<div class="first"><button></button></div><div class="second"><button></button></div>'
    const first = aContext('popup')
    const second = aContext('manager')
    provideContext(docs.querySelector('.first'), first)
    provideContext(docs.querySelector('.second'), second)

    expect(contextOf(docs.querySelector('.first button'))).toBe(first)
    expect(contextOf(docs.querySelector('.second button'))).toBe(second)
  })

  test('raises a ContextError when no element up to the root has one', () => {
    const page = document.createElement('main')
    page.innerHTML = '<button></button>'

    expect(() => contextOf(page.querySelector('button'))).toThrow(ContextError)
  })
})
