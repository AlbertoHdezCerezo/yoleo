/**
 * @jest-environment jsdom
 */
import { html, render } from 'lit-html'
import { AttributeError } from '../../../../../src/lib/ui_framework/errors.js'
import { setProperties } from '../../../../../src/lib/ui_framework/html/lit_directives/properties_directive.js'

describe('setProperties', () => {
  let container

  beforeEach(() => {
    container = document.createElement('div')
  })

  const renderLink = (properties) => {
    render(html`<a ${setProperties(properties)}></a>`, container)
    return container.firstElementChild
  }

  test('sets the properties on the element and never writes them as attributes', () => {
    const yoProps = { size: 'small' }
    const element = renderLink({ yoProps })

    expect(element.yoProps).toBe(yoProps)
    expect(element.getAttributeNames()).toEqual([])
  })

  test('sets a property again when its value changed', () => {
    renderLink({ yoProps: { size: 'small' } })
    const element = renderLink({ yoProps: { size: 'large' } })

    expect(element.yoProps).toEqual({ size: 'large' })
  })

  test('does not set a property again when its value did not change', () => {
    const yoProps = { size: 'small' }
    const element = renderLink({ yoProps })
    element.yoProps = 'changed by the component'
    renderLink({ yoProps })

    expect(element.yoProps).toBe('changed by the component')
  })

  test.each(['innerHTML', 'outerHTML', 'href', 'onclick', 'hidden', 'textContent', '__proto__', 'constructor'])(
    'refuses the built-in property %s', (name) => {
      expect(() => renderLink({ [name]: 'javascript:alert(1)' })).toThrow(AttributeError)
      expect(() => renderLink({ [name]: 'javascript:alert(1)' }))
        .toThrow(`"${name}" is a built-in property of <a> and cannot be set; use an attribute`)
    }
  )

  test('refuses a built-in property before setting any', () => {
    expect(() => renderLink({ yoProps: 'set', innerHTML: '<img src=x onerror=alert(1)>' })).toThrow(AttributeError)
    expect(container.querySelector('img')).toBeNull()
  })
})
