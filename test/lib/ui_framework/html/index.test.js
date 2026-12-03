/**
 * @jest-environment jsdom
 */
import { render } from 'lit-html'
import * as Html from '../../../../src/lib/ui_framework/html/index.js'
import { ClassList } from '../../../../src/lib/ui_framework/html/class_list.js'
import { HtmlTag } from '../../../../src/lib/ui_framework/html/html_tag.js'
import * as LitDirectives from '../../../../src/lib/ui_framework/html/lit_directives/index.js'
import { setAttributes } from '../../../../src/lib/ui_framework/html/lit_directives/attributes_directive.js'
import { setProperties } from '../../../../src/lib/ui_framework/html/lit_directives/properties_directive.js'

describe('Html namespace', () => {
  test('exposes the HTML layer under short names', () => {
    expect({ ...Html }).toEqual({ Tag: HtmlTag, ClassList, LitDirectives })
  })

  test('exposes the lit directives under LitDirectives', () => {
    expect({ ...Html.LitDirectives }).toEqual({ setAttributes, setProperties })
  })

  test('reads well in use', () => {
    const container = document.createElement('div')
    render(Html.Tag.from({ tag: 'button', classes: 'tw:yo-button', attributes: { type: 'button' } })
      .merge({ classes: { 'tw:w-full': true } })
      .render('Download'), container)

    const button = container.firstElementChild
    expect(button.className).toBe('tw:yo-button tw:w-full')
    expect(button.getAttribute('type')).toBe('button')
    expect(button.textContent).toBe('Download')
  })
})
