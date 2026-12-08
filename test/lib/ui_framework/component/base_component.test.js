/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { html, nothing, render } from 'lit-html'
import { BaseComponent } from '../../../../src/lib/ui_framework/component/base_component.js'
import { HtmlTag } from '../../../../src/lib/ui_framework/html/html_tag.js'
import { DeclarationError } from '../../../../src/lib/declarations/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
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

class Button extends BaseComponent {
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

describe('BaseComponent', () => {
  describe('.render', () => {
    describe('with a slot completed in the template', () => {
      class Picker extends BaseComponent {
        static {
          this.identifier = 'yo-common--picker'
          this.rendersOne('trigger', { required: true })
          this.value('align', StimulusValueTypes.String, { default: 'start' })
          this.validates('alignMustBeASide')
        }

        static alignMustBeASide ({ align }) { return ['start', 'end'].includes(align) }

        static template () {
          return this.slots.trigger
        }
      }

      class Toolbar extends BaseComponent {
        static {
          this.identifier = 'yo-common--toolbar'
          this.rendersOne('picker', { component: Picker, completedInTemplate: true })
        }

        static template () {
          return this.slots.picker.render({ slots: { trigger: 'Actions' } })
        }
      }

      test('validates with an id when the caller gives none, so the template can pass its id on', () => {
        class Item extends BaseComponent {
          static {
            this.identifier = 'yo-common--item'
            this.rendersOne('default', { required: true })
            this.validates('itemMustHaveAnId')
          }

          static itemMustHaveAnId ({ id }) { return Boolean(id) }
        }

        class Labelled extends BaseComponent {
          static {
            this.identifier = 'yo-common--labelled'
            this.rendersOne('item', { component: Item, completedInTemplate: true })
          }

          static template () {
            return this.slots.item.render({ id: this.id, slots: { default: 'Actions' } })
          }
        }

        expect(() => Labelled.render({ slots: { item: {} } })).not.toThrow()
      })

      test('accepts the caller\'s options the template completes', () => {
        expect(renderInto(Toolbar.render({ slots: { picker: { values: { align: 'end' } } } })).textContent).toBe('Actions')
      })

      test.each([
        ['an unknown option', { colour: 'red' }],
        ['options that break one of the component\'s own rules, with what the template adds', { values: { align: 'middle' } }]
      ])('raises for %s in render(), before anything is placed', (_, picker) => {
        let error
        try {
          Toolbar.render({ slots: { picker } })
        } catch (raised) {
          error = raised
        }

        expect(error).toBeInstanceOf(ArgumentError)
        expect(error.component).toBe('yo-common--picker')
      })
    })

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
        id: expect.stringMatching(/^yo-common--button-\d+$/),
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
      class Unregistered extends BaseComponent {}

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

    describe('with .validates', () => {
      class Link extends BaseComponent {
        static {
          this.identifier = 'yo-common--link'
          this.defaultTag('a', { allowed: ['a', 'span'] })
          this.validates('linkMustHaveAnHref')
        }

        static linkMustHaveAnHref ({ tag, attributes }) { return tag !== 'a' || Boolean(attributes?.href) }
      }

      test('renders arguments every validation passes', () => {
        expect(renderInto(Link.render({ attributes: { href: '/downloads' } })).getAttribute('href')).toBe('/downloads')
        expect(renderInto(Link.render({ tag: 'span' })).localName).toBe('span')
      })

      test('refuses arguments a validation fails', () => {
        expect(() => Link.render()).toThrow(ArgumentError)
      })
    })

    describe('in place of another element', () => {
      class Summary extends BaseComponent {
        static { this.identifier = 'yo-common--summary' }

        static template () {
          return html`<p>Summary</p>`
        }
      }

      test('renders its template where a plain element of the same tag was, and the plain element again after it', () => {
        const container = document.createElement('div')
        const plain = new HtmlTag({ tag: 'div' }).render(html`<p>Placeholder</p>`)
        const pane = shown => html`<section>${shown}</section>`

        render(pane(plain), container)
        render(pane(Summary.render()), container)
        expect(container.querySelector('section').textContent.trim()).toBe('Summary')

        render(pane(plain), container)
        expect(container.querySelector('section').textContent.trim()).toBe('Placeholder')
      })
    })

    describe('with .defaultTag', () => {
      test('renders a div without a declaration', () => {
        class Panel extends BaseComponent {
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
        class Panel extends BaseComponent {
          static {
            this.identifier = 'yo-common--panel'
            this.defaultTag('section')
          }
        }

        expect(renderInto(Panel.render({ tag: 'aside' })).localName).toBe('aside')
      })
    })

    describe('with .value', () => {
      class Counter extends BaseComponent {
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
        class Menu extends BaseComponent {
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
      class Row extends BaseComponent {
        static {
          this.identifier = 'yo-downloads--row'
          this.prop('download')
          this.data({ state: ({ download }) => download.state })
        }
      }

      test('never writes the props as attributes', () => {
        const element = renderInto(Row.render({ props: { download: { title: 'A paper', state: 'running' } } }))
        const values = element.getAttributeNames().map(name => element.getAttribute(name))

        expect(element.getAttributeNames().filter(name => name.includes('download'))).toEqual([])
        expect(values).not.toContain('A paper')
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
        class Picker extends BaseComponent {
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
      class Toggle extends BaseComponent {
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
        class Section extends BaseComponent {
          static {
            this.identifier = 'yo-common--section'
            this.data({ testId: 'downloads' })
          }
        }

        expect(renderInto(Section.render()).getAttribute('data-test-id')).toBe('downloads')
      })
    })

    describe('with .rendersOne', () => {
      test('requires a required slot', () => {
        expect(() => Button.render()).toThrow(ArgumentError)
        expect(() => Button.render({ slots: { default: null } })).toThrow(ArgumentError)
      })

      test('refuses options a typed slot\'s component refuses, even when the template does not place it', () => {
        class Hint extends BaseComponent {
          static { this.identifier = 'yo-common--hint' }
        }
        class Field extends BaseComponent {
          static {
            this.identifier = 'yo-common--field'
            this.rendersOne('hint', { component: Hint })
          }
        }

        expect(() => Field.render({ slots: { hint: { colour: 'red' } } })).toThrow(ArgumentError)
      })
    })

    describe('with .rendersMany', () => {
      class List extends BaseComponent {
        static {
          this.identifier = 'yo-common--list'
          this.rendersMany('items', { required: true })
        }
      }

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
        class Row extends BaseComponent {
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
        class Send extends BaseComponent {
          static {
            this.identifier = 'yo-common--send'
            this.defaultTag('button')
            this.variants('busy', { false: '', true: 'tw:opacity-60' }, { default: false })
            this.value('count', StimulusValueTypes.Number)
            this.target('label')
            this.actions({ press: 'click' })
          }

          static template () {
            return this.htmlTag('span', { stimulus: [this.stimulus.target('label')] }).render(`${this.count} files`)
          }

          press () { calls.push('send#press') }
        }

        class Form extends BaseComponent {
          static { this.identifier = 'yo-downloads--form' }

          static template () {
            return Send.render({ busy: true, values: { count: 2 }, actions: { press: this.boundMethodToChildComponent('start') } })
          }

          start () { calls.push('form#start') }
        }

        const stimulus = useStimulus(Form, Send)

        beforeEach(() => { calls.length = 0 })

        test('a child in its parent\'s template reads its values and targets, and runs its own method and then the parent\'s', async () => {
          const { element } = await stimulus.mount(Form.render())
          const sendElement = element.firstElementChild
          const send = stimulus.application.getControllerForElementAndIdentifier(sendElement, 'yo-common--send')

          expect(send.busyValue).toBe(true)
          expect(send.countValue).toBe(2)
          expect(send.labelTarget.textContent).toBe('2 files')

          sendElement.click()

          expect(calls).toEqual(['send#press', 'form#start'])
        })
      })
    })
  })

  describe('.template', () => {
    class Summary extends BaseComponent {
      static {
        this.identifier = 'yo-downloads--summary'
        this.variants('open', { false: '', true: 'tw:ring' }, { default: false })
        this.value('count', StimulusValueTypes.Number)
        this.prop('download')
        this.rendersOne('heading')
        this.rendersMany('details')
      }

      static template () {
        return html`
          <h3 id="${this.id}-heading">${this.slots.heading ?? this.download.title}</h3>
          <p>${this.count} files</p>
          ${this.open ? html`<ul>${this.slots.details.map(detail => html`<li>${detail}</li>`)}</ul>` : nothing}`
      }
    }

    class Panel extends BaseComponent {
      static { this.identifier = 'yo-common--panel' }
    }

    const paper = { title: 'A paper' }
    const markup = element => element.innerHTML.replace(/<!--[^>]*-->/g, '').replace(/\s+/g, ' ').trim()

    test('renders inside the element, reading the values, variants, props, slots and id by name', () => {
      const element = renderInto(Summary.render({
        id: 'summary',
        open: true,
        values: { count: 2 },
        props: { download: paper },
        slots: { heading: 'Downloads', details: ['PDF', 'EPUB'] }
      }))

      expect(markup(element)).toBe('<h3 id="summary-heading">Downloads</h3> <p>2 files</p> <ul><li>PDF</li><li>EPUB</li></ul>')
    })

    test('reads the defaults of the values and variants the caller left out, and unfilled slots as empty', () => {
      const element = renderInto(Summary.render({ id: 'summary', props: { download: paper } }))

      expect(markup(element)).toBe('<h3 id="summary-heading">A paper</h3> <p>0 files</p>')
    })

    test('renders nothing by default', () => {
      const element = renderInto(Panel.render())

      expect(element.children).toHaveLength(0)
      expect(element.textContent).toBe('')
    })

    test('places a typed slot as its component, or renders it with extra options', () => {
      class Hint extends BaseComponent {
        static {
          this.identifier = 'yo-common--hint'
          this.rendersOne('default')
        }

        static template () {
          return this.slots.default
        }
      }

      class Field extends BaseComponent {
        static {
          this.identifier = 'yo-common--field'
          this.rendersOne('hint', { component: Hint })
        }

        static template () {
          return this.slots.hint?.render({ id: `${this.id}-hint` })
        }
      }

      const hint = renderInto(Field.render({ id: 'name', slots: { hint: 'Up to 100 characters' } })).firstElementChild

      expect(hint.dataset.controller).toBe('yo-common--hint')
      expect(hint.id).toBe('name-hint')
      expect(hint.textContent).toBe('Up to 100 characters')
      expect(renderInto(Field.render({ id: 'name' })).children).toHaveLength(0)
    })

    test('renders a child component inside its parent, in the same pass', () => {
      class Downloads extends BaseComponent {
        static { this.identifier = 'yo-downloads--list' }

        static template () {
          return Summary.render({ values: { count: 1 }, props: { download: paper } })
        }
      }

      const child = renderInto(Downloads.render()).firstElementChild

      expect(child.dataset.controller).toBe('yo-downloads--summary')
      expect(child.querySelector('h3').textContent).toBe('A paper')
    })

    test('renders again in place when the parent renders it with new arguments', () => {
      const container = document.createElement('div')
      const element = renderInto(Summary.render({ props: { download: paper } }), container)
      const heading = element.querySelector('h3')

      renderInto(Summary.render({ open: true, props: { download: { title: 'A book' } }, slots: { details: ['PDF'] } }), container)

      expect(container.lastElementChild).toBe(element)
      expect(element.querySelector('h3')).toBe(heading)
      expect(heading.textContent).toBe('A book')
      expect(element.querySelector('li').textContent).toBe('PDF')
    })

    describe('with Stimulus', () => {
      class Downloads extends BaseComponent {
        static {
          this.identifier = 'yo-downloads--list'
          this.prop('download')
        }

        static template () {
          return Summary.render({ open: true, values: { count: 3 }, props: { download: this.download } })
        }
      }

      const stimulus = useStimulus(Downloads, Summary)

      test('connects the components rendered inside a parent, which read their values', async () => {
        const { element } = await stimulus.mount(Downloads.render({ props: { download: paper } }))
        const child = element.firstElementChild
        const summary = stimulus.application.getControllerForElementAndIdentifier(child, 'yo-downloads--summary')

        expect(summary.openValue).toBe(true)
        expect(summary.countValue).toBe(3)
      })

      test('keeps the children connected when the parent renders again', async () => {
        const { element } = await stimulus.mount(Downloads.render({ props: { download: paper } }))
        const summary = stimulus.application.getControllerForElementAndIdentifier(element.firstElementChild, 'yo-downloads--summary')

        await stimulus.mount(Downloads.render({ props: { download: { title: 'A book' } } }))

        expect(stimulus.application.getControllerForElementAndIdentifier(element.firstElementChild, 'yo-downloads--summary')).toBe(summary)
        expect(element.querySelector('h3').textContent).toBe('A book')
      })
    })
  })

  describe('with Stimulus', () => {
    const log = []

    class Button extends BaseComponent {
      static {
        this.identifier = 'yo-common--button'
        this.defaultTag('button')
        this.variants('busy', { false: '', true: 'tw:opacity-60' }, { default: false })
        this.rendersOne('default', { required: true })
        this.aria({ busy: ({ busy }) => busy })
        this.actions({ press: 'click' })
      }

      static template () {
        return html`<span>${this.busy ? 'Downloading…' : this.slots.default}</span>`
      }

      press (event) {
        if (this.busyValue) event.stopImmediatePropagation()
      }
    }

    class Options extends BaseComponent {
      static {
        this.identifier = 'yo-common--options'
        this.variants('open', { false: '', true: 'tw:ring' }, { default: false })
        this.rendersOne('default')
        this.prop('folder')
      }

      static template () {
        const toggle = this.htmlTag('button', {
          attributes: { type: 'button' },
          aria: { expanded: this.open },
          stimulus: [this.stimulus.action('click', 'toggle')]
        })
        return html`${toggle.render('Options')}${this.open ? html`<p>${this.slots.default}</p>` : nothing}`
      }

      toggle () { this.openValue = !this.openValue }

      openValueChanged (open) {
        log.push({ open, expanded: this.element.querySelector('button').getAttribute('aria-expanded'), panel: this.element.querySelector('p') !== null })
      }

      propsChanged (props, previous) {
        log.push({ props, previous })
      }
    }

    class NewDownload extends BaseComponent {
      static {
        this.identifier = 'yo-downloads--new-download'
        this.value('downloading', StimulusValueTypes.Boolean)
        this.prop('page')
      }

      static template () {
        return html`
          <h2>${this.page.title}</h2>
          ${Options.render({ slots: { default: 'Folder: /YoLeo' } })}
          ${Button.render({ busy: this.downloading, slots: { default: 'Download' }, actions: { press: this.boundMethodToChildComponent('start') } })}`
      }

      start () {
        log.push('start')
        this.downloadingValue = true
      }
    }

    const stimulus = useStimulus(NewDownload, Options, Button)
    const page = { title: 'Attention Is All You Need' }
    const controllerOf = element => stimulus.application.getControllerForElementAndIdentifier(element, element.dataset.controller)

    beforeEach(() => { log.length = 0 })

    describe('constructor, wrapping each value\'s callback', () => {
      test('runs each value\'s own callback once on connect, without rendering again', async () => {
        const { element } = await stimulus.mount(Options.render())

        expect(log).toEqual([{ open: false, expanded: 'false', panel: false }])
        expect(element.querySelector('button')).toBe(element.firstElementChild)
      })

      test('a value the component sets renders its element and template again, before its own callback runs', async () => {
        const { element } = await stimulus.mount(Options.render({ slots: { default: 'Folder: /YoLeo' } }))
        log.length = 0

        element.querySelector('button').click()
        await nextTick()

        expect(element.className).toBe('tw:ring')
        expect(element.dataset.open).toBe('true')
        expect(element.querySelector('p').textContent).toBe('Folder: /YoLeo')
        expect(log).toEqual([{ open: true, expanded: 'true', panel: true }])
      })

      describe('when the component can\'t render a value it set', () => {
        class Gauge extends BaseComponent {
          static {
            this.identifier = 'yo-common--gauge'
            this.value('level', StimulusValueTypes.Number)
            this.validates('levelCannotBeNegative')
          }

          static levelCannotBeNegative ({ level }) { return level >= 0 }

          static template () {
            return html`<span>${this.level}</span>`
          }

          levelValueChanged (level) { log.push({ level }) }
        }

        const gauge = useStimulus(Gauge)

        test('reports the error to Stimulus, keeps the element\'s last render, and still runs its own callback', async () => {
          const { element, controller } = await gauge.mount(Gauge.render({ values: { level: 1 } }))
          const reported = []
          gauge.application.handleError = (error, message, detail) => reported.push({ error, element: detail.element })
          log.length = 0

          controller.levelValue = -1
          await nextTick()

          expect(reported).toEqual([{ error: expect.any(ArgumentError), element }])
          expect(element.querySelector('span').textContent).toBe('1')
          expect(log).toEqual([{ level: -1 }])
        })
      })
    })

    describe('#propsChanged', () => {
      test('propsChanged runs when the parent passes a new prop', async () => {
        const folder = { path: '/YoLeo' }
        await stimulus.mount(Options.render({ props: { folder } }))
        log.length = 0

        await stimulus.mount(Options.render({ props: { folder: { path: '/Papers' } } }))

        expect(log).toEqual([{ props: { folder: { path: '/Papers' } }, previous: { folder } }])
      })
    })

    describe('a download view', () => {
      const parts = element => ({
        options: element.querySelector('[data-controller="yo-common--options"]'),
        button: element.querySelector('[data-controller="yo-common--button"]')
      })

      test('an event goes up, the parent changes its value, and the change comes down to the child', async () => {
        const { element } = await stimulus.mount(NewDownload.render({ props: { page } }))
        const { button } = parts(element)

        button.click()
        await nextTick()

        expect(log).toContain('start')
        expect(button.getAttribute('aria-busy')).toBe('true')
        expect(button.textContent).toBe('Downloading…')
        expect(controllerOf(button).busyValue).toBe(true)
      })

      test('a child keeps the state it set itself when its parent renders again', async () => {
        const { element } = await stimulus.mount(NewDownload.render({ props: { page } }))
        const { options, button } = parts(element)
        options.querySelector('button').click()
        await nextTick()

        button.click()
        await nextTick()

        expect(options.dataset.open).toBe('true')
        expect(options.querySelector('p')).not.toBeNull()
        expect(button.textContent).toBe('Downloading…')
      })

      test('the child\'s own method stops the parent\'s while busy', async () => {
        const { element } = await stimulus.mount(NewDownload.render({ props: { page } }))
        const { button } = parts(element)
        button.click()
        await nextTick()
        log.length = 0

        button.click()
        await nextTick()

        expect(log).not.toContain('start')
      })
    })
  })

  describe('#props', () => {
    const read = []

    class Download extends BaseComponent {
      static {
        this.identifier = 'yo-downloads--download'
        this.prop('page')
        this.actions({ start: 'click' })
      }

      static template () {
        return this.page?.title
      }

      start () { read.push(this.props) }
    }

    const stimulus = useStimulus(Download)
    const paper = { title: 'A paper' }

    beforeEach(() => { read.length = 0 })

    test('are the props the parent passed last, for the component\'s actions', async () => {
      const { element } = await stimulus.mount(Download.render({ props: { page: paper } }))
      element.click()

      await stimulus.mount(Download.render({ props: { page: { title: 'A book' } } }))
      element.click()

      expect(read).toEqual([{ page: paper }, { page: { title: 'A book' } }])
    })

    test('are empty for an element no parent\'s template rendered', async () => {
      const { controller } = await stimulus.mount(html`<div data-controller="yo-downloads--download"></div>`)

      expect(controller.props).toEqual({})
    })
  })
})
