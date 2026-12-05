/**
 * @jest-environment jsdom
 */
import * as Common from '../../../src/components/common/index.js'
import InlineMessage from '../../../src/components/common/inline_message_controller.js'
import { html } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'

const NAME_MISSING = 'Give the document a name.'
const BASE_LOOK = ['tw:m-0', 'tw:inline-flex', 'tw:items-start', 'tw:gap-1.5', 'tw:font-ui', 'tw:text-xs', 'tw:leading-4', 'tw:font-semibold']
const COLOURS = ['tw:text-ink-muted', 'tw:text-success', 'tw:text-attention', 'tw:text-danger']

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const iconOf = element => element.firstElementChild
const iconNameOf = element => iconOf(element).getAttribute('data-yo-common--icon-name-value')
const wordsOf = element => element.lastElementChild

describe('InlineMessage', () => {
  describe('.render', () => {
    test('renders a span in the default variant: muted, with the info icon at 14px and the words', async () => {
      const { element } = await mount(InlineMessage, { slots: { default: NAME_MISSING } })

      expect(element.localName).toBe('span')
      expect(element.dataset.variant).toBe('default')
      expect([...element.classList]).toEqual(expect.arrayContaining([...BASE_LOOK, 'tw:text-ink-muted']))
      expect(iconOf(element).dataset.controller).toBe('yo-common--icon')
      expect(iconNameOf(element)).toBe('info')
      expect(wordsOf(element).textContent).toBe(NAME_MISSING)
    })

    test.each([
      ['success', 'tw:text-success', 'check'],
      ['attention', 'tw:text-attention', 'alert'],
      ['danger', 'tw:text-danger', 'no-access']
    ])('the %s variant swaps the colour to %s and the icon to %s', async (variant, colour, icon) => {
      const { element } = await mount(InlineMessage, { variant, slots: { default: NAME_MISSING } })

      expect(element.dataset.variant).toBe(variant)
      expect(element.classList).toContain(colour)
      COLOURS.filter(other => other !== colour).forEach(other => expect(element.classList).not.toContain(other))
      expect(iconNameOf(element)).toBe(icon)
    })

    test('sizes the icon at 14px, 1px lower, instead of the Icon\'s 16px', async () => {
      const { element } = await mount(InlineMessage, { slots: { default: NAME_MISSING } })
      const icon = iconOf(element)

      expect([...icon.classList]).toEqual(expect.arrayContaining(['tw:size-3.5', 'tw:mt-px']))
      expect(icon.classList).not.toContain('tw:size-4')
      expect(icon.getAttribute('aria-hidden')).toBe('true')
    })

    test('writes the id, for a field\'s aria-describedby to point at', async () => {
      const { element } = await mount(InlineMessage, { variant: 'danger', id: 'name-message', slots: { default: NAME_MISSING } })

      expect(element.id).toBe('name-message')
    })

    test('places a template in the words, such as one with a link', async () => {
      const { element } = await mount(InlineMessage, {
        variant: 'danger',
        slots: { default: html`arxiv.org already has a configuration. <a href="#edit">Edit it</a> instead.` }
      })

      expect(wordsOf(element).querySelector('a').textContent).toBe('Edit it')
      expect(wordsOf(element).textContent).toBe('arxiv.org already has a configuration. Edit it instead.')
    })

    test('without announce, has no role', async () => {
      const { element } = await mount(InlineMessage, { variant: 'danger', slots: { default: NAME_MISSING } })

      expect(element.hasAttribute('role')).toBe(false)
    })

    test('announced, a danger message is an alert', async () => {
      const { element } = await mount(InlineMessage, { variant: 'danger', values: { announce: true }, slots: { default: NAME_MISSING } })

      expect(element.getAttribute('role')).toBe('alert')
    })

    test.each(['default', 'success', 'attention'])('announced, a %s message is a status', async (variant) => {
      const { element } = await mount(InlineMessage, { variant, values: { announce: true }, slots: { default: 'Saved' } })

      expect(element.getAttribute('role')).toBe('status')
    })

    test('renders as a paragraph when it stands on its own line', async () => {
      const { element } = await mount(InlineMessage, { tag: 'p', slots: { default: NAME_MISSING } })

      expect(element.localName).toBe('p')
    })

    test('renders only as a span or a paragraph', () => {
      expect(() => InlineMessage.render({ tag: 'div', slots: { default: NAME_MISSING } })).toThrow(ArgumentError)
    })

    test('refuses a message without words', () => {
      const error = errorFrom(() => InlineMessage.render({ variant: 'danger' }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--inline-message')
    })
  })

  describe('Common index', () => {
    test('exports InlineMessage', () => {
      expect(Common.InlineMessage).toBe(InlineMessage)
    })
  })
})
