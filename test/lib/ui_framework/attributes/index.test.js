import * as Attributes from '../../../../src/lib/ui_framework/attributes/index.js'
import { AriaAttribute } from '../../../../src/lib/ui_framework/attributes/aria_attribute.js'
import { AttributeList } from '../../../../src/lib/ui_framework/attributes/attribute_list.js'
import { DataAttribute } from '../../../../src/lib/ui_framework/attributes/data_attribute.js'
import { HtmlAttribute } from '../../../../src/lib/ui_framework/attributes/html_attribute.js'
import * as Stimulus from '../../../../src/lib/ui_framework/attributes/stimulus/index.js'
import { StimulusActionAttribute } from '../../../../src/lib/ui_framework/attributes/stimulus/action_attribute.js'
import { StimulusControllerAttribute } from '../../../../src/lib/ui_framework/attributes/stimulus/controller_attribute.js'
import { StimulusActionParamAttribute } from '../../../../src/lib/ui_framework/attributes/stimulus/action_param_attribute.js'
import { StimulusTargetAttribute } from '../../../../src/lib/ui_framework/attributes/stimulus/target_attribute.js'
import { StimulusValueAttribute } from '../../../../src/lib/ui_framework/attributes/stimulus/value_attribute.js'
import { StimulusValueTypes } from '../../../../src/lib/ui_framework/attributes/definitions/stimulus/value_types/index.js'

describe('Attributes namespace', () => {
  test('exposes the attribute classes under short names', () => {
    expect({ ...Attributes }).toEqual({
      List: AttributeList,
      Html: HtmlAttribute,
      Aria: AriaAttribute,
      Data: DataAttribute,
      Stimulus
    })
  })

  test('exposes the Stimulus attributes under Stimulus', () => {
    expect({ ...Attributes.Stimulus }).toEqual({
      Action: StimulusActionAttribute,
      Controller: StimulusControllerAttribute,
      ActionParam: StimulusActionParamAttribute,
      Target: StimulusTargetAttribute,
      Value: StimulusValueAttribute,
      ValueTypes: StimulusValueTypes
    })
  })

  test('reads well in use', () => {
    const list = new Attributes.List([
      new Attributes.Html('type', 'button'),
      new Attributes.Aria('busy', false),
      new Attributes.Data('section', 'downloads'),
      new Attributes.Stimulus.Controller('yo-ui--button')
    ])

    expect(list.toObject()).toEqual({ type: 'button', 'aria-busy': 'false', 'data-section': 'downloads', 'data-controller': 'yo-ui--button' })
  })
})
