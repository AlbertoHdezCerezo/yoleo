import * as Definitions from '../../../../../src/lib/ui_framework/attributes/definitions/index.js'
import { BaseAriaDefinition } from '../../../../../src/lib/ui_framework/attributes/definitions/aria_definitions.js'
import { BaseHtmlDefinition } from '../../../../../src/lib/ui_framework/attributes/definitions/html_definitions.js'

describe('Definitions namespace', () => {
  test('exposes the definition classes under short names', () => {
    expect({ ...Definitions }).toEqual({
      Aria: BaseAriaDefinition,
      Html: BaseHtmlDefinition
    })
  })

  test('reads well in use', () => {
    expect(Definitions.Aria.for('busy').coerceValue(true, 'aria-busy')).toBe('true')
    expect(Definitions.Html.for('hidden').coerceValue(true, 'hidden')).toBe('')
  })
})
