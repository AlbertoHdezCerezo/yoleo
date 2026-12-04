/**
 * @jest-environment jsdom
 */
import { BaseComponent } from '../../../../src/lib/ui_framework/component/base_component.js'
import { componentHtmlTagFor } from '../../../../src/lib/ui_framework/component/html_tag.js'
import { ComponentRenderArguments } from '../../../../src/lib/ui_framework/component/render_arguments.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { StimulusValueTypes } from '../../../../src/lib/ui_framework/index.js'

class Button extends BaseComponent {
  static {
    this.identifier = 'yo-common--button'
    this.defaultTag('button')
    this.variants('size', { small: 'tw:h-7', medium: 'tw:h-9' }, { default: 'medium' })
    this.value('count', StimulusValueTypes.Number)
    this.classes('tw:inline-flex tw:border')
    this.aria({ label: 'Download' })
    this.actions({ press: 'click' })
  }

  press () {}
}

const htmlTagFor = passed => componentHtmlTagFor(Button, new ComponentRenderArguments(Button, passed))

describe('componentHtmlTagFor', () => {
  test('builds the identity, then the definition, then the caller\'s arguments', () => {
    const htmlTag = htmlTagFor({
      size: 'small',
      values: { count: 2 },
      id: 'start',
      classes: { 'tw:border': false, 'tw:w-full': true },
      aria: { label: 'Start' },
      actions: { press: { identifier: 'yo-downloads--new-download', method: 'start' } }
    })

    expect(htmlTag.domAttributes).toEqual({
      class: 'tw:inline-flex tw:h-7 tw:w-full',
      id: 'start',
      'aria-label': 'Start',
      'data-size': 'small',
      'data-component': 'common--button',
      'data-controller': 'yo-common--button',
      'data-action': 'click->yo-common--button#press click->yo-downloads--new-download#start'
    })
  })

  test('leaves the Stimulus values out', () => {
    expect(Object.keys(htmlTagFor({ values: { count: 2 } }).domAttributes).filter(name => name.endsWith('-value'))).toEqual([])
  })

  test('refuses what the attribute classes refuse, naming the component', () => {
    expect(() => htmlTagFor({ aria: { expandd: true } })).toThrow(ArgumentError)
  })
})
