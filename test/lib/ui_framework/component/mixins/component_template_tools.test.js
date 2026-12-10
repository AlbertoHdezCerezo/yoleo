/**
 * @jest-environment jsdom
 */
import { render } from 'lit-html'
import { BaseComponent } from '../../../../../src/lib/ui_framework/component/base_component.js'
import { ComponentTemplateTools } from '../../../../../src/lib/ui_framework/component/mixins/component_template_tools.js'
import { ComponentStimulusAttributes } from '../../../../../src/lib/ui_framework/component/stimulus_attributes.js'
import { ArgumentError } from '../../../../../src/lib/ui_framework/errors.js'
import { HtmlTag } from '../../../../../src/lib/ui_framework/html/html_tag.js'
import { DEFAULT_LANGUAGE, I18n, Translations } from '../../../../../src/lib/i18n/index.js'

class Form extends BaseComponent {
  static {
    this.identifier = 'yo-downloads--form'
    this.target('list')
    this.translations(new Translations({ en: { links: { one: '%{count} link', other: '%{count} links' } }, de: { links: { one: '%{count} Link', other: '%{count} Links' } } }))
  }

  start () {}
}

// An object a template runs on, with the mixin attached, as ComponentRenderArguments attaches it.
class TemplateScope {
  static {
    Object.defineProperties(this.prototype, Object.getOwnPropertyDescriptors(ComponentTemplateTools))
  }

  get identifier () { return Form.identifier }
  get definition () { return Form.definition }
}

describe('ComponentTemplateTools', () => {
  describe('#htmlTag', () => {
    test('builds an element for the template', () => {
      const tag = new TemplateScope().htmlTag('p', { id: 'hint', aria: { live: 'polite' } })
      const container = document.createElement('div')
      render(tag.render('Up to 100 MB'), container)
      const element = container.firstElementChild

      expect(tag).toBeInstanceOf(HtmlTag)
      expect(element.id).toBe('hint')
      expect(element.getAttribute('aria-live')).toBe('polite')
      expect(element.textContent).toBe('Up to 100 MB')
    })

    test('refuses an attribute the attribute classes refuse', () => {
      expect(() => new TemplateScope().htmlTag('p', { attributes: { onclick: 'alert(1)' } })).toThrow(ArgumentError)
    })
  })

  describe('#stimulus', () => {
    test('builds Stimulus attributes with the component\'s identifier', () => {
      const { stimulus } = new TemplateScope()

      expect(stimulus).toBeInstanceOf(ComponentStimulusAttributes)
      expect(stimulus.target('list').domAttributeName).toBe('data-yo-downloads--form-target')
    })
  })

  describe('#boundMethodToChildComponent', () => {
    test('names one of the component\'s methods with its identifier', () => {
      expect(new TemplateScope().boundMethodToChildComponent('start')).toEqual({ identifier: 'yo-downloads--form', method: 'start' })
    })

    test.each(['strat', 'connect', 'constructor', 'identifier'])('refuses %j, which the component does not define', (name) => {
      expect(() => new TemplateScope().boundMethodToChildComponent(name)).toThrow(ArgumentError)
    })
  })

  describe('#t', () => {
    afterEach(() => {
      I18n.use(DEFAULT_LANGUAGE)
    })

    test('is a text of the component\'s translations, in the page\'s language', () => {
      expect(new TemplateScope().t('links', { count: 1 })).toBe('1 link')

      I18n.use('de')
      expect(new TemplateScope().t('links', { count: 1200 })).toBe('1.200 Links')
    })
  })
})
