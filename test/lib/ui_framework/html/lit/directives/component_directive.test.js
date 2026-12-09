/**
 * @jest-environment jsdom
 */
import { html, nothing, render } from 'lit-html'
import { BaseComponent } from '../../../../../../src/lib/ui_framework/component/base_component.js'
import { componentDirectiveOf } from '../../../../../../src/lib/ui_framework/html/lit/directives/component_directive.js'
import { ArgumentError } from '../../../../../../src/lib/ui_framework/errors.js'
import { StimulusValueTypes } from '../../../../../../src/lib/ui_framework/index.js'

class Options extends BaseComponent {
  static {
    this.identifier = 'yo-common--options'
    this.variants('open', { false: '', true: 'tw:ring' }, { default: false })
    this.value('count', StimulusValueTypes.Number)
    this.prop('download')
    this.classes('tw:block')
    this.aria({ expanded: ({ open }) => open })
  }

  static template () {
    return html`<h3>${this.download?.title}</h3>${this.open ? html`<p>${this.count} files</p>` : nothing}`
  }
}

class Panel extends BaseComponent {
  static {
    this.identifier = 'yo-common--panel'
    this.variants('open', { false: '', true: 'tw:ring' }, { default: false })
  }
}

const paper = { title: 'A paper' }
const book = { title: 'A book' }

describe('componentDirective', () => {
  let container

  beforeEach(() => {
    container = document.createElement('div')
  })

  // Renders into the same container, as a parent rendering again does.
  const parentRenders = template => {
    render(template, container)
    return container.firstElementChild
  }

  const openValue = element => element.getAttribute('data-yo-common--options-open-value')

  describe('#update, when the parent renders', () => {
    test('writes the element, its variants\' values and the values passed, and renders the template inside', () => {
      const element = parentRenders(Options.render({ props: { download: paper } }))

      expect(element.className).toBe('tw:block')
      expect(element.getAttribute('aria-expanded')).toBe('false')
      expect(openValue(element)).toBe('false')
      expect(element.hasAttribute('data-yo-common--options-count-value')).toBe(false)
      expect(element.querySelector('h3').textContent).toBe('A paper')
    })

    test('renders again in place with the new arguments', () => {
      const element = parentRenders(Options.render({ props: { download: paper } }))

      parentRenders(Options.render({ open: true, values: { count: 2 }, props: { download: book } }))

      expect(container.firstElementChild).toBe(element)
      expect(element.className).toBe('tw:block tw:ring')
      expect(openValue(element)).toBe('true')
      expect(element.getAttribute('data-yo-common--options-count-value')).toBe('2')
      expect(element.querySelector('p').textContent).toBe('2 files')
    })

    test('removes a value\'s attribute when the parent stops passing it', () => {
      const element = parentRenders(Options.render({ values: { count: 2 } }))

      parentRenders(Options.render())

      expect(element.hasAttribute('data-yo-common--options-count-value')).toBe(false)
    })

    test('keeps a value the component set when the parent passes the same one as before', () => {
      const element = parentRenders(Options.render({ props: { download: paper } }))
      componentDirectiveOf(element).refresh({ open: true, count: 0 })

      parentRenders(Options.render({ classes: 'tw:w-full', props: { download: book } }))

      expect(element.className).toBe('tw:block tw:ring tw:w-full')
      expect(element.getAttribute('aria-expanded')).toBe('true')
      expect(element.querySelector('h3').textContent).toBe('A book')
      expect(element.querySelector('p')).not.toBeNull()
    })

    test('lets a value the parent changed win over the one the component set', () => {
      const element = parentRenders(Options.render({ open: true, values: { count: 1 } }))
      componentDirectiveOf(element).refresh({ open: true, count: 5 })

      parentRenders(Options.render({ open: true, values: { count: 2 } }))

      expect(element.getAttribute('data-yo-common--options-count-value')).toBe('2')
      expect(element.querySelector('p').textContent).toBe('2 files')
    })

    test('tells the component\'s controller when a prop is replaced, and only then', () => {
      const changes = []
      const element = parentRenders(Options.render({ props: { download: paper } }))
      componentDirectiveOf(element).attach({ propsChanged: (props, previous) => changes.push([props, previous]) })

      parentRenders(Options.render({ classes: 'tw:w-full', props: { download: paper } }))
      parentRenders(Options.render({ props: { download: book } }))

      expect(changes).toEqual([[{ download: book }, { download: paper }]])
    })

    test('starts over when another component takes the same place', () => {
      const element = parentRenders(Options.render({ open: true }))

      parentRenders(Panel.render())

      expect(element.dataset.controller).toBe('yo-common--panel')
      expect(element.className).toBe('')
      expect(element.getAttribute('data-yo-common--panel-open-value')).toBe('false')
      expect(element.hasAttribute('aria-expanded')).toBe(false)
    })
  })

  describe('#update, giving the element an id', () => {
    test('builds the render arguments once: a typed slot\'s component renders once in render()\'s check and once in the element', () => {
      let rendered = 0
      class Hint extends BaseComponent {
        static {
          this.identifier = 'yo-common--hint'
          this.rendersOne('default')
        }

        static render (passed) {
          rendered += 1
          return super.render(passed)
        }
      }
      class Labelled extends BaseComponent {
        static {
          this.identifier = 'yo-common--labelled'
          this.rendersOne('hint', { component: Hint })
        }

        static template () {
          return this.slots.hint.render()
        }
      }

      parentRenders(Labelled.render({ slots: { hint: 'Up to 100 characters' } }))

      expect(rendered).toBe(2)
    })

    class Field extends BaseComponent {
      static {
        this.identifier = 'yo-common--field'
        this.aria({ describedby: ({ id }) => `${id}-hint` })
      }

      static template () {
        return html`<p id="${this.id}-hint">Up to 100 characters</p>`
      }
    }

    const generatedId = /^yo-common--field-\d+$/

    test('gives an element without one an id of its own, read by the declarations and the template from the first render', () => {
      const element = parentRenders(Field.render())

      expect(element.id).toMatch(generatedId)
      expect(element.getAttribute('aria-describedby')).toBe(`${element.id}-hint`)
      expect(element.querySelector('p').id).toBe(`${element.id}-hint`)
    })

    test('gives each element a different one', () => {
      render(html`${Field.render()}${Field.render()}`, container)
      const [first, second] = container.children

      expect(first.id).not.toBe(second.id)
    })

    test('keeps it when the parent renders again', () => {
      const element = parentRenders(Field.render())
      const { id } = element

      parentRenders(Field.render({ classes: 'tw:w-full' }))

      expect(element.id).toBe(id)
    })

    test('uses the parent\'s id when it gives one, and its own again when the parent stops', () => {
      const element = parentRenders(Field.render({ id: 'name' }))
      expect(element.id).toBe('name')
      expect(element.querySelector('p').id).toBe('name-hint')

      parentRenders(Field.render())

      expect(element.id).toMatch(generatedId)
      expect(element.querySelector('p').id).toBe(`${element.id}-hint`)
    })
  })

  describe('#refresh', () => {
    class Gauge extends BaseComponent {
      static {
        this.identifier = 'yo-common--gauge'
        this.value('level', StimulusValueTypes.Number)
        this.classes('tw:block')
        this.data({ level: ({ level }) => level })
        this.validates('levelCannotBeNegative')
      }

      static levelCannotBeNegative ({ level }) { return level >= 0 }

      static template () {
        if (this.level > 9) throw new RangeError('the gauge stops at 9')
        return html`<span>${this.level}</span>`
      }
    }

    test.each([
      ['a value that breaks one of its rules', -1, ArgumentError],
      ['a value its template fails on', 10, RangeError]
    ])('throws before writing anything for %s, and keeps the values of its last render', (_, level, ErrorKind) => {
      const element = parentRenders(Gauge.render({ values: { level: 1 } }))
      const directive = componentDirectiveOf(element)

      expect(() => directive.refresh({ level })).toThrow(ErrorKind)
      expect(element.dataset.level).toBe('1')
      expect(element.querySelector('span').textContent).toBe('1')

      parentRenders(Gauge.render({ classes: 'tw:w-full', values: { level: 1 } }))
      expect(element.className).toBe('tw:block tw:w-full')
      expect(element.querySelector('span').textContent).toBe('1')
    })

    test('throws before writing anything when its new values give a child a typed slot its component refuses', () => {
      class Picker extends BaseComponent {
        static {
          this.identifier = 'yo-common--picker'
          this.rendersOne('trigger', { required: true })
          this.rendersMany('items', { required: true })
        }

        static template () {
          return html`${this.slots.trigger.render()}${this.slots.items.map(item => item.render())}`
        }
      }

      class Toolbar extends BaseComponent {
        static {
          this.identifier = 'yo-common--toolbar'
          this.rendersOne('picker', { component: Picker })
        }

        static template () {
          return this.slots.picker.render({ slots: { trigger: 'Actions' } })
        }
      }

      class Form extends BaseComponent {
        static {
          this.identifier = 'yo-common--form'
          this.value('items', StimulusValueTypes.Array)
          this.value('wide', StimulusValueTypes.Boolean)
          this.data({ wide: ({ wide }) => String(wide) })
        }

        static template () {
          return Toolbar.render({ slots: { picker: { slots: { items: this.items } } } })
        }
      }

      const element = parentRenders(Form.render({ values: { items: ['Pause'] } }))

      expect(() => componentDirectiveOf(element).refresh({ items: [], wide: true })).toThrow(ArgumentError)
      expect(element.dataset.wide).toBe('false')
      expect(element.textContent).toBe('ActionsPause')
    })

    test('validates the component\'s own rules again with the new values', () => {
      class Counter extends BaseComponent {
        static {
          this.identifier = 'yo-common--counter'
          this.value('count', StimulusValueTypes.Number)
          this.validates('countCannotBeNegative')
        }

        static countCannotBeNegative ({ count }) { return count >= 0 }
      }

      const directive = componentDirectiveOf(parentRenders(Counter.render({ values: { count: 1 } })))

      expect(() => directive.refresh({ count: -1 })).toThrow(ArgumentError)
    })

    test('renders the element and the template again with the component\'s new values', () => {
      const element = parentRenders(Options.render())

      componentDirectiveOf(element).refresh({ open: true, count: 3 })

      expect(element.className).toBe('tw:block tw:ring')
      expect(element.getAttribute('aria-expanded')).toBe('true')
      expect(element.querySelector('p').textContent).toBe('3 files')
    })

    test('leaves the Stimulus values to Stimulus', () => {
      const element = parentRenders(Options.render())

      componentDirectiveOf(element).refresh({ open: true, count: 3 })

      expect(openValue(element)).toBe('false')
    })

    test('renders nothing again when the values are the ones it rendered', () => {
      const element = parentRenders(Options.render())
      const heading = element.querySelector('h3')
      heading.textContent = 'changed outside'

      componentDirectiveOf(element).refresh({ open: false, count: 0 })

      expect(heading.textContent).toBe('changed outside')
    })
  })

  describe('#update, when the parent\'s render fails', () => {
    class Gauge extends BaseComponent {
      static {
        this.identifier = 'yo-common--gauge'
        this.value('level', StimulusValueTypes.Number)
        this.prop('label')
      }

      static template () {
        if (this.level > 9) throw new RangeError('the gauge stops at 9')
        return html`<span>${this.label}: ${this.level}</span>`
      }
    }

    test('raises in the parent\'s render, and keeps the arguments and values of its last render', () => {
      const element = parentRenders(Gauge.render({ values: { level: 1 }, props: { label: 'Files' } }))
      const directive = componentDirectiveOf(element)

      expect(() => parentRenders(Gauge.render({ values: { level: 10 }, props: { label: 'Pages' } }))).toThrow(RangeError)

      expect(directive.props).toEqual({ label: 'Files' })
      expect(element.querySelector('span').textContent).toBe('Files: 1')
    })
  })

  describe('#props', () => {
    test('are the props the parent passed last', () => {
      const element = parentRenders(Options.render({ props: { download: paper } }))
      parentRenders(Options.render({ props: { download: book } }))

      expect(componentDirectiveOf(element).props).toEqual({ download: book })
    })
  })

  describe('#valueNames', () => {
    test('are the component\'s values and variants', () => {
      expect(componentDirectiveOf(parentRenders(Options.render())).valueNames).toEqual(['count', 'open'])
    })
  })
})

describe('componentDirectiveOf', () => {
  test('is undefined for an element no component\'s render() placed', () => {
    expect(componentDirectiveOf(document.createElement('div'))).toBeUndefined()
  })
})
