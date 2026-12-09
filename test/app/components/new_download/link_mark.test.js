/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { LinkMarkComponent } from '../../../../src/app/components/new_download/link_mark_component.js'
import { BaseComponent, html } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import * as Components from '../../../../src/app/components/index.js'

const LABEL = 'Send to reMarkable with YoLeo'
const MARK = { values: { label: LABEL } }

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const buttonOf = element => element.querySelector('button')
const classesOf = element => [...element.classList]

// The widget view, as it will place a mark after a link: it opens the card when the mark asks.
const opened = []
class Widget extends BaseComponent {
  static {
    this.identifier = 'yo-test--widget'
  }

  static template () {
    return html`${LinkMarkComponent.render({ ...MARK, actions: { open: this.boundMethodToChildComponent('openCard') } })}`
  }

  openCard () {
    opened.push('card')
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountWidget = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Widget.identifier, Widget)
  render(Widget.render(), container)
  await application.start()
  return container.querySelector('[data-controller="yo-new-download--link-mark"]')
}
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  opened.length = 0
})

describe('LinkMark', () => {
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders a span holding one primary Button, named by the label, that opens a dialog', async () => {
      const { element } = await mount(LinkMarkComponent, { id: 'mark', ...MARK })
      const button = buttonOf(element)

      expect(element.localName).toBe('span')
      expect(element.querySelectorAll('button')).toHaveLength(1)
      expect(button.dataset.controller).toBe('yo-ui--button')
      expect(button.dataset.variant).toBe('primary')
      expect(button.id).toBe('mark-button')
      expect(button.getAttribute('aria-label')).toBe(LABEL)
      expect(button.getAttribute('aria-haspopup')).toBe('dialog')
      expect(button.getAttribute('aria-expanded')).toBe('false')
    })

    test('the "Y" is hidden from screen readers', async () => {
      const { element } = await mount(LinkMarkComponent, MARK)
      const letter = buttonOf(element).querySelector('[aria-hidden="true"]')

      expect(letter.textContent).toBe('Y')
    })

    test('at rest, writes data-pointed and data-expanded as false, and the button draws the 6px square at the link\'s end corner, with no hit area', async () => {
      const { element } = await mount(LinkMarkComponent, MARK)

      expect(element.dataset.pointed).toBe('false')
      expect(element.dataset.expanded).toBe('false')
      expect(element.classList).toContain('tw:relative')
      expect(classesOf(buttonOf(element))).toEqual(
        expect.arrayContaining(['tw:size-1.5', 'tw:absolute', 'tw:bottom-full', 'tw:start-0.5', 'tw:after:hidden']))
    })

    test('replaces Button\'s size and interface font', async () => {
      const { element } = await mount(LinkMarkComponent, MARK)
      const classes = classesOf(buttonOf(element))

      expect(classes).not.toContain('tw:h-9.5')
      expect(classes).not.toContain('tw:font-ui')
      expect(classes).toContain('tw:font-content')
    })

    test('replaces Button\'s focus edge and shadow with its own 2px ink outline, 2px out, and never moves on press', async () => {
      const { element } = await mount(LinkMarkComponent, MARK)
      const classes = classesOf(buttonOf(element))
      const focusLook = classes.filter(name => /focus-visible:(outline|shadow)/.test(name))

      expect(focusLook).toEqual(['tw:focus-visible:outline-2', 'tw:focus-visible:outline-ink', 'tw:focus-visible:outline-offset-2'])
      expect(classes.filter(name => name.includes('translate-'))).toEqual([])
    })

    test('grows and shrinks smoothly, unless the user asks for reduced motion', async () => {
      const { element } = await mount(LinkMarkComponent, MARK)

      expect(classesOf(buttonOf(element))).toEqual(
        expect.arrayContaining(['tw:transition-[width,height,font-size]', 'tw:motion-reduce:transition-none']))
    })

    test.each([
      ['pointed', ['tw:group-data-[pointed=true]:size-4.5', 'tw:group-data-[pointed=true]:after:block']],
      ['expanded', ['tw:group-data-[expanded=true]:size-4.5', 'tw:group-data-[expanded=true]:after:block']]
    ])('%s writes its data attribute, which the button\'s 18px look and hit area read', async (variant, awake) => {
      const { element } = await mount(LinkMarkComponent, { ...MARK, [variant]: true })

      expect(element.dataset[variant]).toBe('true')
      expect(element.classList).toContain('tw:group')
      expect(classesOf(buttonOf(element))).toEqual(expect.arrayContaining(awake))
    })

    test('expanded says aria-expanded on the button', async () => {
      const { element } = await mount(LinkMarkComponent, { ...MARK, expanded: true })

      expect(buttonOf(element).getAttribute('aria-expanded')).toBe('true')
    })

    test('no label is refused by its rule', () => {
      const error = errorFrom(() => LinkMarkComponent.render())

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-new-download--link-mark')
    })

    test('renders only as a span', () => {
      expect(() => LinkMarkComponent.render({ ...MARK, tag: 'button' })).toThrow(ArgumentError)
    })
  })

  describe('#requestOpen', () => {
    test('pressing the button dispatches open', async () => {
      const { element } = await mount(LinkMarkComponent, MARK)
      const events = []
      element.addEventListener('yo-new-download--link-mark:open', event => events.push(event))

      buttonOf(element).click()

      expect(events).toHaveLength(1)
    })

    test('pressing the button runs the caller\'s method once', async () => {
      const element = await mountWidget()

      buttonOf(element).click()

      expect(opened).toEqual(['card'])
    })
  })
})
