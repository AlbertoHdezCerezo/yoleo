import { BaseComponent } from '../../../src/lib/ui_framework/component/base_component.js'
import { DeclarationError } from '../../../src/lib/declarations/index.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import * as Components from '../../../src/app/components/index.js'

// Stands in for a Stimulus Application: records what is registered.
const fakeApplication = () => {
  const registered = []
  return { registered, register: (identifier, controller) => registered.push({ identifier, controller }) }
}

describe('register', () => {
  test('gives each component its identifier, yo-<namespace>--<name>, with words joined by -', () => {
    class Button extends BaseComponent {}
    class ProgressBar extends BaseComponent {}
    class Form extends BaseComponent {}
    register(fakeApplication(), { Ui: { Button, ProgressBar }, NewDownload: { Form } })

    expect(Button.identifier).toBe('yo-ui--button')
    expect(ProgressBar.identifier).toBe('yo-ui--progress-bar')
    expect(Form.identifier).toBe('yo-new-download--form')
  })

  test('joins every namespace it is nested in into the identifier, with --', () => {
    class DownloadsSection extends BaseComponent {}
    class Button extends BaseComponent {}
    register(fakeApplication(), { Surfaces: { Manager: { Sections: { DownloadsSection } } }, Ui: { Button } })

    expect(DownloadsSection.identifier).toBe('yo-surfaces--manager--sections--downloads-section')
    expect(Button.identifier).toBe('yo-ui--button')
  })

  test('registers each component with Stimulus under its identifier', () => {
    class Button extends BaseComponent {}
    const application = fakeApplication()
    register(application, { Ui: { Button } })

    expect(application.registered).toEqual([{ identifier: 'yo-ui--button', controller: Button }])
  })

  test('refuses a component whose definition is wrong, before registering it', () => {
    class Button extends BaseComponent {
      static {
        this.actions({ press: 'click' }) // no press() method
      }
    }
    const application = fakeApplication()

    expect(() => register(application, { Ui: { Button } })).toThrow(DeclarationError)
    expect(application.registered).toEqual([])
  })

  test('every component under src/app/components/ and src/lib/ui_framework/components/ declares itself correctly, with the identifier its path gives', () => {
    const application = fakeApplication()

    register(application, Components)

    expect(application.registered).not.toHaveLength(0)
    expect(application.registered).toContainEqual({ identifier: 'yo-ui--progress-bar', controller: Components.Ui.ProgressBar })
  })
})
