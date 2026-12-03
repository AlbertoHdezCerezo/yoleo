import * as Attributes from '../../../../src/lib/ui_framework/attributes/index.js'
import { AriaAttribute } from '../../../../src/lib/ui_framework/attributes/aria_attribute.js'
import { AttributeList } from '../../../../src/lib/ui_framework/attributes/attribute_list.js'
import { DataAttribute } from '../../../../src/lib/ui_framework/attributes/data_attribute.js'
import { HtmlAttribute } from '../../../../src/lib/ui_framework/attributes/html_attribute.js'

describe('Attributes namespace', () => {
  test('exposes the attribute classes under short names', () => {
    expect({ ...Attributes }).toEqual({
      List: AttributeList,
      Html: HtmlAttribute,
      Aria: AriaAttribute,
      Data: DataAttribute
    })
  })

  test('reads well in use', () => {
    const list = new Attributes.List([
      new Attributes.Html('type', 'button'),
      new Attributes.Aria('busy', false),
      new Attributes.Data('section', 'downloads')
    ])

    expect(list.toObject()).toEqual({ type: 'button', 'aria-busy': 'false', 'data-section': 'downloads' })
  })
})
