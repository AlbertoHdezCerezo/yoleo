/**
 * @jest-environment jsdom
 */
import { html, noChange, render } from 'lit-html'
import { Directive, directive } from 'lit-html/directive.js'
import * as Attributes from '../../../../src/lib/ui_framework/attributes/index.js'
import { AttributeError } from '../../../../src/lib/ui_framework/errors.js'
import { ClassList } from '../../../../src/lib/ui_framework/html/class_list.js'
import { HtmlTag } from '../../../../src/lib/ui_framework/html/html_tag.js'

// The rendered markup without lit's comment markers.
const markup = container => container.innerHTML.replace(/<!--[^>]*-->/g, '')

describe('HtmlTag', () => {
  let container

  beforeEach(() => {
    container = document.createElement('div')
  })

  const renderInto = (template) => {
    render(template, container)
    return container.firstElementChild
  }

  const button = () => new HtmlTag({
    tag: 'button',
    classes: ClassList.from('tw:yo-button'),
    attributes: new Attributes.List([
      new Attributes.Html('id', 'start-download'),
      new Attributes.Html('type', 'button'),
      new Attributes.Aria('busy', false),
      new Attributes.Data('section', 'downloads')
    ])
  })

  describe('constructor', () => {
    test.each(['<button onclick>', 'button onclick', 'button>', 'Button', 'yo--icon', '', 'img/'])(
      'refuses the tag name %j, which is not a plain HTML tag name', (tag) => {
        expect(() => new HtmlTag({ tag })).toThrow(AttributeError)
      }
    )
  })

  describe('.from', () => {
    test('builds the same element from plain values', () => {
      const tag = HtmlTag.from({
        tag: 'button',
        id: 'start-download',
        classes: 'tw:yo-button',
        attributes: { type: 'button' },
        aria: { busy: false },
        data: { section: 'downloads' }
      })

      const expected = document.createElement('div')
      render(button().render('Download'), expected)
      render(tag.render('Download'), container)

      expect(markup(container)).toBe(markup(expected))
    })

    test('adds Stimulus attributes after the others', () => {
      const element = renderInto(HtmlTag.from({
        tag: 'div',
        data: { section: 'downloads' },
        stimulus: [new Attributes.Stimulus.Controller('yo-common--button')]
      }).render())

      expect(element.getAttributeNames()).toEqual(['data-section', 'data-controller'])
      expect(element.getAttribute('data-controller')).toBe('yo-common--button')
    })

    test('validates the values through the attribute classes', () => {
      expect(() => HtmlTag.from({ tag: 'div', aria: { expandd: true } }))
        .toThrow(AttributeError)
      expect(() => HtmlTag.from({ tag: 'a', attributes: { href: 'javascript:alert(1)' } }))
        .toThrow(AttributeError)
      expect(() => HtmlTag.from({ tag: 'iframe', attributes: { srcdoc: '<script>alert(1)</script>' } }))
        .toThrow(AttributeError)
    })
  })

  describe('#merge', () => {
    test('merges classes and attributes, the last word winning', () => {
      const element = renderInto(button().merge({
        classes: { 'tw:yo-button': false, 'tw:w-full': true },
        attributes: { type: 'submit' },
        aria: { busy: true }
      }).render('Download'))

      expect(element.className).toBe('tw:w-full')
      expect(element.getAttribute('type')).toBe('submit')
      expect(element.getAttribute('aria-busy')).toBe('true')
      expect(element.getAttribute('data-section')).toBe('downloads')
    })

    test('joins Stimulus attributes that accept multiple values', () => {
      const action = (method) => new Attributes.Stimulus.Action({ event: 'click', identifier: 'yo-common--menu', method })
      const element = renderInto(HtmlTag.from({ tag: 'button', stimulus: [action('close')] })
        .merge({ stimulus: [action('choose')] })
        .render())

      expect(element.dataset.action).toBe('click->yo-common--menu#close click->yo-common--menu#choose')
    })

    test('replaces the id, and null removes it', () => {
      expect(renderInto(button().merge({ id: 'stop' }).render()).id).toBe('stop')
      expect(renderInto(button().merge({ id: null }).render()).hasAttribute('id')).toBe(false)
    })

    test('keeps the id when none is given', () => {
      expect(renderInto(button().merge({ aria: { busy: true } }).render()).id).toBe('start-download')
    })

    test('merges properties by name', () => {
      const element = renderInto(HtmlTag.from({ tag: 'div', properties: { yoProps: 1, yoItems: [] } })
        .merge({ properties: { yoProps: 2 } })
        .render())

      expect(element.yoProps).toBe(2)
      expect(element.yoItems).toEqual([])
    })

    test('returns a new tag and leaves the original as it was', () => {
      const original = button()
      const merged = original.merge({ classes: 'tw:w-full' })

      expect(merged).not.toBe(original)
      expect(renderInto(original.render()).className).toBe('tw:yo-button')
    })
  })

  describe('#domAttributes', () => {
    test('maps each attribute name to the value render() writes, classes included', () => {
      expect(button().merge({ attributes: { type: null } }).domAttributes).toEqual({
        class: 'tw:yo-button',
        id: 'start-download',
        type: null,
        'aria-busy': 'false',
        'data-section': 'downloads'
      })
    })

    test('leaves the class out when no class is on', () => {
      expect(HtmlTag.from({ tag: 'div', classes: { 'tw:a': false } }).domAttributes).toEqual({ class: null })
    })
  })

  describe('#render', () => {
    // An element directive that writes one attribute, standing in for a component's.
    const writesAnAttribute = directive(class extends Directive {
      render () { return noChange }
      update ({ element }) {
        element.setAttribute('data-written', 'yes')
        return noChange
      }
    })

    test('places the tag\'s directive on the element, next to its own attributes', () => {
      const element = renderInto(new HtmlTag({ tag: 'p', directive: writesAnAttribute() }).render('Hint'))

      expect(element.getAttributeNames()).toEqual(['data-written'])
      expect(element.textContent).toBe('Hint')
    })

    test('keeps the directive through merge', () => {
      const element = renderInto(new HtmlTag({ tag: 'p', directive: writesAnAttribute() }).merge({ id: 'hint' }).render())

      expect(element.id).toBe('hint')
      expect(element.dataset.written).toBe('yes')
    })

    test('gives an element with a directive and no content a template of its own, so lit never reuses a plain one for it', () => {
      // stands in for a component's directive, which renders its template inside the element
      const rendersInside = directive(class extends Directive {
        render () { return noChange }
        update ({ element }) {
          render(html`<b>Component</b>`, element)
          return noChange
        }
      })
      const pane = shown => html`<section>${shown}</section>`

      render(pane(new HtmlTag({ tag: 'div' }).render(html`<i>Plain</i>`)), container)
      render(pane(new HtmlTag({ tag: 'div', directive: rendersInside() }).render()), container)

      expect(container.querySelector('section').textContent.trim()).toBe('Component')
    })

    test('places the directive on a void element too', () => {
      render(new HtmlTag({ tag: 'input', directive: writesAnAttribute() }).render(), container)

      expect(markup(container)).toBe('<input data-written="yes">')
    })

    test('renders the element with its classes, attributes and content', () => {
      render(button().merge({ classes: { 'tw:w-full': true } }).render(html`<span>Download</span>`), container)

      expect(markup(container)).toBe(
        '<button class="tw:yo-button tw:w-full" id="start-download" type="button" aria-busy="false" ' +
        'data-section="downloads"><span>Download</span></button>'
      )
    })

    test('renders Stimulus attributes from the list', () => {
      const element = renderInto(new HtmlTag({
        tag: 'div',
        attributes: new Attributes.List([new Attributes.Stimulus.Controller('yo-ui--button')])
      }).render())

      expect(element.getAttribute('data-controller')).toBe('yo-ui--button')
    })

    test('renders text content as text, never as markup', () => {
      render(HtmlTag.from({ tag: 'span' }).render('<img src=x onerror=alert(1)>'), container)

      expect(container.querySelector('img')).toBeNull()
      expect(container.firstElementChild.textContent).toBe('<img src=x onerror=alert(1)>')
    })

    test('renders an empty element without content', () => {
      render(HtmlTag.from({ tag: 'p' }).render(), container)

      expect(markup(container)).toBe('<p></p>')
    })

    test('leaves the class attribute out when no class is on', () => {
      expect(renderInto(HtmlTag.from({ tag: 'div', classes: { 'tw:a': false } }).render()).hasAttribute('class'))
        .toBe(false)
    })

    test('renders custom element tags', () => {
      expect(renderInto(HtmlTag.from({ tag: 'yo-icon' }).render()).localName).toBe('yo-icon')
    })

    test('renders void elements without content or closing tag', () => {
      render(HtmlTag.from({ tag: 'input', attributes: { type: 'text', required: true } }).render(), container)

      expect(markup(container)).toBe('<input type="text" required="">')
    })

    test('removes the attributes that went away on the next render', () => {
      const tag = HtmlTag.from({
        tag: 'button',
        classes: 'tw:a',
        attributes: { type: 'button', disabled: true },
        aria: { busy: true },
        data: { section: 'downloads' }
      })
      render(tag.render('Go'), container)
      render(tag.merge({
        classes: { 'tw:a': false },
        attributes: { disabled: false },
        aria: { busy: null },
        data: { section: null }
      }).render('Go'), container)

      expect(markup(container)).toBe('<button type="button">Go</button>')
    })

    test('updates changed values on the same element', () => {
      const tag = HtmlTag.from({ tag: 'div', aria: { busy: true } })
      const element = renderInto(tag.render())
      render(tag.merge({ aria: { busy: false } }).render(), container)

      expect(container.firstElementChild).toBe(element)
      expect(element.getAttribute('aria-busy')).toBe('false')
    })

    test('sets properties on the element and never writes them as attributes', () => {
      const yoProps = { size: 'small' }
      const element = renderInto(HtmlTag.from({ tag: 'yo-icon', properties: { yoProps } }).render())

      expect(element.yoProps).toBe(yoProps)
      expect(element.getAttributeNames()).toEqual([])
    })

    test('refuses a built-in DOM property', () => {
      expect(() => renderInto(HtmlTag.from({ tag: 'a', properties: { href: 'javascript:alert(1)' } }).render()))
        .toThrow(AttributeError)
    })
  })
})
