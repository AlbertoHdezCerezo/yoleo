import * as Definitions from '../../../../../src/lib/ui_framework/attributes/definitions/index.js'
import { BaseAriaDefinition } from '../../../../../src/lib/ui_framework/attributes/definitions/aria_definitions.js'
import { BaseHtmlDefinition } from '../../../../../src/lib/ui_framework/attributes/definitions/html_definitions.js'
import * as Stimulus from '../../../../../src/lib/ui_framework/attributes/definitions/stimulus/index.js'
import { actionDefinition } from '../../../../../src/lib/ui_framework/attributes/definitions/stimulus/action_definition.js'
import { controllerDefinition } from '../../../../../src/lib/ui_framework/attributes/definitions/stimulus/controller_definition.js'
import { actionParamDefinition } from '../../../../../src/lib/ui_framework/attributes/definitions/stimulus/action_param_definition.js'
import { targetDefinition } from '../../../../../src/lib/ui_framework/attributes/definitions/stimulus/target_definition.js'
import { StimulusValueTypes } from '../../../../../src/lib/ui_framework/attributes/definitions/stimulus/value_definitions.js'

describe('Definitions namespace', () => {
  test('exposes the definition classes under short names', () => {
    expect({ ...Definitions }).toEqual({
      Aria: BaseAriaDefinition,
      Html: BaseHtmlDefinition,
      Stimulus
    })
  })

  test('exposes the Stimulus definitions under Stimulus', () => {
    expect({ ...Definitions.Stimulus }).toEqual({
      Action: actionDefinition,
      Controller: controllerDefinition,
      ActionParam: actionParamDefinition,
      Target: targetDefinition,
      ValueTypes: StimulusValueTypes
    })
  })

  test('reads well in use', () => {
    expect(Definitions.Aria.for('busy').coerceValue(true, 'aria-busy')).toBe('true')
    expect(Definitions.Html.for('hidden').coerceValue(true, 'hidden')).toBe('')
    expect(Definitions.Stimulus.Controller.coerceValue('yo-ui--button', 'data-controller')).toBe('yo-ui--button')
  })
})
