import { BaseComponent } from '../../../src/lib/ui_framework/component/base_component.js'
import { DeclarationError } from '../../../src/lib/ui_framework/errors.js'
import { identifierForPath, register } from '../../../src/lib/ui_framework/registry.js'
import { allComponents } from '../../support/components.js'

// Stands in for a Stimulus Application: records what is registered.
const fakeApplication = () => {
  const registered = []
  return { registered, register: (identifier, controller) => registered.push({ identifier, controller }) }
}

describe('identifierForPath', () => {
  test('names a component yo-<namespace>--<name>', () => {
    expect(identifierForPath('./common/button_controller.js')).toBe('yo-common--button')
  })

  test('writes _ as -', () => {
    expect(identifierForPath('./downloads/new_download_controller.js')).toBe('yo-downloads--new-download')
  })

  test('reads the path from the components folder on', () => {
    expect(identifierForPath('../src/components/common/button_controller.js')).toBe('yo-common--button')
    expect(identifierForPath('/Users/someone/yoleo/src/components/downloads/new_download_controller.js'))
      .toBe('yo-downloads--new-download')
  })
})

describe('register', () => {
  const entry = (path, Component) => ({ path, module: { default: Component } })

  test('gives each component its identifier from its path', () => {
    class Button extends BaseComponent {}
    class NewDownload extends BaseComponent {}
    register(fakeApplication(), [
      entry('./common/button_controller.js', Button),
      entry('./downloads/new_download_controller.js', NewDownload)
    ])

    expect(Button.identifier).toBe('yo-common--button')
    expect(NewDownload.identifier).toBe('yo-downloads--new-download')
  })

  test('registers each component with Stimulus under its identifier', () => {
    class Button extends BaseComponent {}
    const application = fakeApplication()
    register(application, [entry('./common/button_controller.js', Button)])

    expect(application.registered).toEqual([{ identifier: 'yo-common--button', controller: Button }])
  })

  test('refuses a component whose definition is wrong, before registering it', () => {
    class Button extends BaseComponent {
      static {
        this.actions({ press: 'click' }) // no press() method
      }
    }
    const application = fakeApplication()

    expect(() => register(application, [entry('./common/button_controller.js', Button)])).toThrow(DeclarationError)
    expect(application.registered).toEqual([])
  })

  test('every component under src/components/ declares itself correctly', async () => {
    const components = await allComponents()

    expect(components).not.toHaveLength(0)
    components.forEach(component => expect(() => register(fakeApplication(), [component])).not.toThrow())
  })
})
