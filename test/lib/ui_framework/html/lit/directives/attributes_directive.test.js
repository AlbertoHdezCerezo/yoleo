/**
 * @jest-environment jsdom
 */
import { html, render } from 'lit-html'
import { setAttributes, writeChangedAttributes } from '../../../../../../src/lib/ui_framework/html/lit/directives/attributes_directive.js'

describe('setAttributes', () => {
  let container

  beforeEach(() => {
    container = document.createElement('div')
  })

  const renderDiv = (attributes) => {
    render(html`<div class="kept" ${setAttributes(attributes)}></div>`, container)
    return container.firstElementChild
  }

  test('writes the attributes and leaves out null values', () => {
    const element = renderDiv({ id: 'start', hidden: '', title: null })

    expect(element.getAttributeNames()).toEqual(['class', 'id', 'hidden'])
    expect(element.getAttribute('id')).toBe('start')
  })

  test('removes the attributes that went away or became null on the next render', () => {
    renderDiv({ id: 'start', title: 'Start', role: 'status' })
    const element = renderDiv({ id: 'stop', title: null })

    expect(element.getAttributeNames()).toEqual(['class', 'id'])
    expect(element.getAttribute('id')).toBe('stop')
  })

  test('leaves the attributes it did not write alone', () => {
    renderDiv({ id: 'start' })

    expect(renderDiv({}).getAttributeNames()).toEqual(['class'])
  })

  test('keeps runtime changes to an attribute whose value did not change', () => {
    const element = renderDiv({ 'aria-expanded': 'false' })
    element.setAttribute('aria-expanded', 'true')
    renderDiv({ 'aria-expanded': 'false' })

    expect(element.getAttribute('aria-expanded')).toBe('true')
  })

  test('writes values as text, never as markup', () => {
    const element = renderDiv({ title: '"><img src=x onerror=alert(1)>' })

    expect(element.getAttribute('title')).toBe('"><img src=x onerror=alert(1)>')
    expect(container.querySelector('img')).toBeNull()
  })
})

describe('writeChangedAttributes', () => {
  test('writes what changed since the previous call, removes what is gone, and returns what it wrote', () => {
    const element = document.createElement('div')
    element.setAttribute('data-other', 'kept')
    const previous = writeChangedAttributes(element, {}, { id: 'start', hidden: '', title: 'Start' })

    const written = writeChangedAttributes(element, previous, { id: 'start', hidden: null, title: 'Go' })

    expect(written).toEqual({ id: 'start', title: 'Go' })
    expect(element.getAttribute('title')).toBe('Go')
    expect(element.hasAttribute('hidden')).toBe(false)
    expect(element.getAttribute('data-other')).toBe('kept')
  })

  test('leaves an attribute alone when its value did not change since the previous call', () => {
    const element = document.createElement('div')
    const previous = writeChangedAttributes(element, {}, { 'aria-expanded': 'false' })
    element.setAttribute('aria-expanded', 'true')

    writeChangedAttributes(element, previous, { 'aria-expanded': 'false' })

    expect(element.getAttribute('aria-expanded')).toBe('true')
  })
})
