/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { Component } from '../../../../src/lib/ui_framework/component/component.js'
import { ArgumentError, DeclarationError } from '../../../../src/lib/ui_framework/errors.js'
import { StimulusValueTypes } from '../../../../src/lib/ui_framework/index.js'

const renderInto = (template, container = document.createElement('div')) => {
  render(template, container)
  return container.lastElementChild
}

// Stimulus connects controllers from a MutationObserver callback.
const nextTick = () => new Promise(resolve => setTimeout(resolve, 0))

const start = { identifier: 'yo-downloads--new-download', method: 'start' }

// Starts Stimulus on a container in the document for the tests of a
// describe block, with the given components registered.
const useStimulus = (...components) => {
  const stimulus = {}

  beforeEach(() => {
    stimulus.container = document.createElement('div')
    document.body.append(stimulus.container)
    stimulus.application = Application.start(stimulus.container)
    components.forEach(component => stimulus.application.register(component.identifier, component))
  })

  afterEach(() => {
    stimulus.application.stop()
    stimulus.container.remove()
  })

  stimulus.mount = async (template, container = stimulus.container) => {
    const element = renderInto(template, container)
    await nextTick()
    const component = components.find(candidate => element.dataset.controller === candidate.identifier)
    return { element, controller: stimulus.application.getControllerForElementAndIdentifier(element, component.identifier) }
  }

  return stimulus
}

const calls = []

class Form extends Component {
  static { this.identifier = 'yo-downloads--form' }
  start () { calls.push('form#start') }
  cancel () {}
}

class Button extends Component {
  static {
    this.identifier = 'yo-common--button'
    this.defaultTag('button', { allowed: ['button', 'a'] })
    this.variants('variant', { default: 'tw:bg-surface', primary: 'tw:bg-ink' }, { default: 'default' })
    this.variants('size', { small: 'tw:h-7', medium: 'tw:h-9' }, { default: 'medium' })
    this.variants('busy', { false: '', true: 'tw:opacity-60' }, { default: false })
    this.value('count', StimulusValueTypes.Number)
    this.rendersOne('default', { required: true })
    this.classes('tw:inline-flex tw:border')
    this.attribute({ type: ({ tag }) => (tag === 'button' ? 'button' : null) })
    this.aria({ busy: ({ busy }) => busy })
    this.actions({ press: 'click', focus: 'focus' })
  }

  press () {}
  focus () {}
}

// The descriptors Button writes for its own actions, before any caller's.
const BUTTON_ACTIONS = 'click->yo-common--button#press focus->yo-common--button#focus'
// Button's own actions, with the caller's method on press.
const BUTTON_ACTIONS_WITH_START = 'click->yo-common--button#press click->yo-downloads--new-download#start focus->yo-common--button#focus'

const label = { slots: { default: 'Download' } }

describe('Component', () => {
  describe('.render', () => {
    test('writes the identity from the identifier', () => {
      const element = renderInto(Button.render(label))

      expect(element.dataset.component).toBe('common--button')
      expect(element.dataset.controller).toBe('yo-common--button')
    })

    test('applies the caller\'s options last', () => {
      const element = renderInto(Button.render({
        ...label,
        id: 'start-download',
        classes: { 'tw:w-full': true, 'tw:border': false },
        attributes: { type: 'submit' },
        aria: { describedby: 'download-checks' },
        data: { testId: 'start' }
      }))

      expect(element.id).toBe('start-download')
      expect(element.className).toBe('tw:inline-flex tw:bg-surface tw:h-9 tw:w-full')
      expect(element.getAttribute('type')).toBe('submit')
      expect(element.getAttribute('aria-describedby')).toBe('download-checks')
      expect(element.getAttribute('aria-busy')).toBe('false')
      expect(element.dataset.testId).toBe('start')
    })

    test('renders the documented example', () => {
      const element = renderInto(Button.render({
        variant: 'primary',
        classes: { 'tw:w-full': true },
        aria: { describedby: 'download-checks' },
        slots: { default: 'Download' },
        actions: { press: start }
      }))

      expect(Object.fromEntries(element.getAttributeNames().map(name => [name, element.getAttribute(name)]))).toEqual({
        class: 'tw:inline-flex tw:border tw:bg-ink tw:h-9 tw:w-full',
        type: 'button',
        'aria-busy': 'false',
        'aria-describedby': 'download-checks',
        'data-variant': 'primary',
        'data-size': 'medium',
        'data-busy': 'false',
        'data-component': 'common--button',
        'data-controller': 'yo-common--button',
        'data-yo-common--button-variant-value': 'primary',
        'data-yo-common--button-size-value': 'medium',
        'data-yo-common--button-busy-value': 'false',
        'data-action': BUTTON_ACTIONS_WITH_START
      })
    })

    test.each([
      ['an option the definition does not declare', { colour: 'red' }],
      ['an unknown ARIA attribute', { aria: { expandd: true } }],
      ['an event handler attribute', { attributes: { onclick: 'alert(1)' } }],
      ['a method of an invalid identifier', { actions: { press: { identifier: 'Bad', method: 'start' } } }]
    ])('refuses %s', (_, options) => {
      expect(() => Button.render({ ...label, ...options })).toThrow(ArgumentError)
    })

    test('refuses to render a component that is not registered', () => {
      class Unregistered extends Component {}

      expect(() => Unregistered.render()).toThrow(DeclarationError)
    })

    test('refuses to render a subclass that is not registered, instead of rendering it as its parent', () => {
      class UnregisteredButton extends Button {}

      expect(() => UnregisteredButton.render(label)).toThrow(DeclarationError)
    })

    describe('for a subclass', () => {
      class DangerButton extends Button {
        static {
          this.identifier = 'yo-common--danger-button'
          this.classes('tw:text-danger')
          this.value('confirm', StimulusValueTypes.Boolean)
        }
      }

      test('a subclass adds to its parent\'s declarations', () => {
        const element = renderInto(DangerButton.render({ ...label, values: { confirm: true } }))

        expect(element.localName).toBe('button')
        expect(element.className).toBe('tw:inline-flex tw:border tw:text-danger tw:bg-surface tw:h-9')
        expect(element.getAttribute('data-yo-common--danger-button-confirm-value')).toBe('true')
      })

      test('the parent keeps its own declarations', () => {
        expect(renderInto(Button.render(label)).className).toBe('tw:inline-flex tw:border tw:bg-surface tw:h-9')
        expect(() => Button.render({ ...label, values: { confirm: true } })).toThrow(ArgumentError)
      })
    })

    describe('with .defaultTag', () => {
      test('renders a div without a declaration', () => {
        class Panel extends Component {
          static { this.identifier = 'yo-common--panel' }
        }

        expect(renderInto(Panel.render()).localName).toBe('div')
      })

      test('renders the declared tag when the caller passes none', () => {
        expect(renderInto(Button.render(label)).localName).toBe('button')
      })

      test('lets the caller pick another allowed tag', () => {
        expect(renderInto(Button.render({ ...label, tag: 'a' })).localName).toBe('a')
      })

      test('accepts any tag without an allowed list', () => {
        class Panel extends Component {
          static {
            this.identifier = 'yo-common--panel'
            this.defaultTag('section')
          }
        }

        expect(renderInto(Panel.render({ tag: 'aside' })).localName).toBe('aside')
      })
    })

    describe('with .value', () => {
      class Counter extends Component {
        static {
          this.identifier = 'yo-common--counter'
          this.value('count', StimulusValueTypes.Number, { default: 1 })
          this.value('label', StimulusValueTypes.String)
          this.data({ summary: ({ count, label }) => `${label}:${count}` })
        }
      }

      test('writes the values the caller passes as Stimulus values', () => {
        const element = renderInto(Counter.render({ values: { count: 3 } }))

        expect(element.getAttribute('data-yo-common--counter-count-value')).toBe('3')
        expect(element.hasAttribute('data-yo-common--counter-label-value')).toBe(false)
      })

      test('passes the declared default, or the type\'s empty value, to declaration functions', () => {
        expect(renderInto(Counter.render()).dataset.summary).toBe(':1')
        expect(renderInto(Counter.render({ values: { count: 2, label: 'Files' } })).dataset.summary).toBe('Files:2')
      })

      test('accepts only the values in its in list', () => {
        class Menu extends Component {
          static {
            this.identifier = 'yo-common--menu'
            this.value('align', StimulusValueTypes.String, { default: 'start', in: ['start', 'end'] })
          }
        }

        expect(renderInto(Menu.render({ values: { align: 'end' } })).getAttribute('data-yo-common--menu-align-value')).toBe('end')
        expect(() => Menu.render({ values: { align: 'middle' } })).toThrow(ArgumentError)
      })
    })

    describe('with .prop', () => {
      class Row extends Component {
        static {
          this.identifier = 'yo-downloads--row'
          this.prop('download')
          this.data({ state: ({ download }) => download.state })
        }
      }

      test('hands props over as the element\'s yoProps, never as attributes', () => {
        const download = { title: 'A paper', state: 'running' }
        const element = renderInto(Row.render({ props: { download } }))

        expect(element.yoProps).toEqual({ download })
        expect(element.yoProps.download).toBe(download)
        expect(element.getAttributeNames()).not.toContain('download')
      })

      test('passes the props to declaration functions', () => {
        expect(renderInto(Row.render({ props: { download: { state: 'failed' } } })).dataset.state).toBe('failed')
      })
    })

    describe('with .variants', () => {
      test('adds the chosen key\'s classes, its data attribute and its value', () => {
        const element = renderInto(Button.render({ ...label, variant: 'primary', size: 'small' }))

        expect(element.className).toBe('tw:inline-flex tw:border tw:bg-ink tw:h-7')
        expect(element.dataset.variant).toBe('primary')
        expect(element.dataset.size).toBe('small')
        expect(element.getAttribute('data-yo-common--button-variant-value')).toBe('primary')
      })

      test('uses the default key when the caller passes none', () => {
        const element = renderInto(Button.render(label))

        expect(element.dataset.variant).toBe('default')
        expect(element.dataset.size).toBe('medium')
        expect(element.getAttribute('data-yo-common--button-size-value')).toBe('medium')
      })

      test('takes a boolean for a yes/no variant', () => {
        const element = renderInto(Button.render({ ...label, busy: true }))

        expect(element.dataset.busy).toBe('true')
        expect(element.getAttribute('data-yo-common--button-busy-value')).toBe('true')
        expect(element.className).toContain('tw:opacity-60')
        expect(() => Button.render({ ...label, busy: 'yes' })).toThrow(ArgumentError)
      })

      test('writes a camelCase name as a kebab-case data attribute', () => {
        class Picker extends Component {
          static {
            this.identifier = 'yo-common--picker'
            this.variants('alignContent', { center: 'tw:justify-center', start: 'tw:justify-start' }, { default: 'center' })
          }
        }

        expect(renderInto(Picker.render({ alignContent: 'start' })).getAttribute('data-align-content')).toBe('start')
      })

      test('refuses a key that is not declared', () => {
        expect(() => Button.render({ ...label, size: 'huge' })).toThrow(ArgumentError)
      })
    })

    describe('with .classes', () => {
      class Toggle extends Component {
        static {
          this.identifier = 'yo-common--toggle'
          this.classes('tw:inline-flex')
          this.classes('tw:ring')
        }
      }

      test('adds the base classes, in order', () => {
        expect(renderInto(Toggle.render()).className).toBe('tw:inline-flex tw:ring')
      })
    })

    describe('with .attribute', () => {
      test('writes fixed attributes and computes the others from the rendered tag', () => {
        expect(renderInto(Button.render(label)).getAttribute('type')).toBe('button')
        expect(renderInto(Button.render({ ...label, tag: 'a' })).hasAttribute('type')).toBe(false)
      })
    })

    describe('with .aria', () => {
      test('writes ARIA attributes computed from the values', () => {
        expect(renderInto(Button.render(label)).getAttribute('aria-busy')).toBe('false')
        expect(renderInto(Button.render({ ...label, busy: true })).getAttribute('aria-busy')).toBe('true')
      })
    })

    describe('with .data', () => {
      test('writes data attributes with camelCase keys', () => {
        class Section extends Component {
          static {
            this.identifier = 'yo-common--section'
            this.data({ testId: 'downloads' })
          }
        }

        expect(renderInto(Section.render()).getAttribute('data-test-id')).toBe('downloads')
      })
    })

    describe('with .rendersOne', () => {
      test('hands the slots over as the element\'s yoSlots', () => {
        expect(renderInto(Button.render(label)).yoSlots).toEqual({ default: 'Download' })
      })

      test('requires a required slot', () => {
        expect(() => Button.render()).toThrow(ArgumentError)
        expect(() => Button.render({ slots: { default: null } })).toThrow(ArgumentError)
      })
    })

    describe('with .rendersMany', () => {
      class List extends Component {
        static {
          this.identifier = 'yo-common--list'
          this.rendersMany('items', { required: true })
        }
      }

      test('hands the parts over as an array', () => {
        expect(renderInto(List.render({ slots: { items: ['One', 'Two'] } })).yoSlots).toEqual({ items: ['One', 'Two'] })
      })

      test('requires at least one part in a required slot', () => {
        expect(() => List.render({ slots: { items: [] } })).toThrow(ArgumentError)
      })
    })

    describe('with .actions', () => {
      test('runs each action\'s own method on its events', () => {
        expect(renderInto(Button.render(label)).dataset.action).toBe(BUTTON_ACTIONS)
      })

      test('runs the caller\'s methods after the component\'s own, on each event', () => {
        const element = renderInto(Button.render({ ...label, actions: { press: start } }))

        expect(element.dataset.action).toBe(BUTTON_ACTIONS_WITH_START)
      })

      test('keeps the events in declared order and the methods in the order passed', () => {
        class Row extends Component {
          static {
            this.identifier = 'yo-downloads--row'
            this.actions({ open: ['click', 'keydown.enter'] })
          }

          open () {}
        }
        const validate = { ...start, method: 'validate' }

        expect(renderInto(Row.render({ actions: { open: [validate, start] } })).dataset.action).toBe(
          'click->yo-downloads--row#open click->yo-downloads--new-download#validate click->yo-downloads--new-download#start ' +
          'keydown.enter->yo-downloads--row#open keydown.enter->yo-downloads--new-download#validate keydown.enter->yo-downloads--new-download#start'
        )
      })

      describe('with Stimulus', () => {
        class Send extends Component {
          static {
            this.identifier = 'yo-common--send'
            this.defaultTag('button')
            this.variants('busy', { false: '', true: 'tw:opacity-60' }, { default: false })
            this.value('count', StimulusValueTypes.Number)
            this.actions({ press: 'click' })
          }

          press () { calls.push('send#press') }
        }

        const stimulus = useStimulus(Form, Send)

        beforeEach(() => { calls.length = 0 })

        test('a child reads its values, and runs its own method and then the parent\'s on the action\'s event', async () => {
          const { element: formElement, controller: form } = await stimulus.mount(Form.render())
          const { element: sendElement, controller: send } = await stimulus.mount(
            Send.render({ busy: true, values: { count: 2 }, actions: { press: form.boundMethodToChildComponent('start') } }),
            formElement
          )

          expect(send.busyValue).toBe(true)
          expect(send.countValue).toBe(2)

          sendElement.click()

          expect(calls).toEqual(['send#press', 'form#start'])
        })
      })
    })
  })

  describe('#boundMethodToChildComponent', () => {
    const stimulus = useStimulus(Form)

    test('names one of the component\'s methods', async () => {
      const { controller: form } = await stimulus.mount(Form.render())

      expect(form.boundMethodToChildComponent('start')).toEqual({ identifier: 'yo-downloads--form', method: 'start' })
    })

    test.each(['strat', 'connect', 'boundMethodToChildComponent', 'constructor', 'identifier'])('refuses %j, which the class does not define', async (name) => {
      const { controller: form } = await stimulus.mount(Form.render())

      expect(() => form.boundMethodToChildComponent(name)).toThrow(ArgumentError)
    })
  })
})
