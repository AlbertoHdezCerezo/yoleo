/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { LinkComponent } from '../../../../src/lib/ui_framework/components/link_component.js'
import { PairingCodeBlockComponent } from '../../../../src/app/components/pairing/pairing_code_block_component.js'
import { html } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import * as Components from '../../../../src/app/components/index.js'

// Made-up codes only (SE-5).
const FAKE_CODE = 'ABCD1234'

const CAPTION = 'Letters and numbers. Capitals or not, it doesn’t matter.'
const FAILURE = 'This code didn’t work. Check the characters, or get a new code: each one works only once and expires.'

/** A function, so each block renders a LinkComponent of its own. */
const instructions = () => [
  html`On a computer, sign in to your reMarkable account at ${LinkComponent.render({
    attributes: { href: 'https://my.remarkable.com' },
    values: { external: true, externalHint: '(opens in a new tab)' },
    slots: { default: 'my.remarkable.com' }
  })}.`,
  'Open the page for connecting a new app and get a one-time code.',
  'Enter the eight characters below. The code works once and expires soon.'
]

/** The "Pairing code" field as the view passes it: typing, connecting, or refused. */
const code = ({ connecting = false, failure = null } = {}) => ({
  inactive: connecting,
  invalid: Boolean(failure),
  values: { touched: Boolean(failure) },
  slots: {
    label: 'Pairing code',
    codeInput: {},
    caption: connecting || failure ? null : CAPTION,
    validation: failure ? { variant: 'danger', slots: { default: failure } } : null
  }
})

const block = (state = {}) => ({ id: 'pairing', slots: { instructions: instructions(), code: code(state) } })

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const listOf = element => element.querySelector('ol')
const fieldOf = element => element.querySelector('[data-component="ui--form-control"]')
const codeInputOf = element => element.querySelector('[data-component="ui--code-input"]')
const inputOf = element => element.querySelector('input')

describe('PairingCodeBlock', () => {
  // render() outside mount() needs the identifiers registration gives
  beforeAll(() => register(new Application(), Components))

  describe('.render', () => {
    test('renders the instructions as an ordered list, one item per line, in order, then the field', async () => {
      const { element } = await mount(PairingCodeBlockComponent, block())

      expect(element.localName).toBe('div')
      expect([...element.children].map(child => child.localName)).toEqual(['ol', 'div'])
      expect([...listOf(element).children].map(item => item.localName)).toEqual(['li', 'li', 'li'])
      expect([...listOf(element).children].map(item => item.textContent.replace(/\s+/g, ' ').trim())).toEqual([
        'On a computer, sign in to your reMarkable account at my.remarkable.com (opens in a new tab).',
        'Open the page for connecting a new app and get a one-time code.',
        'Enter the eight characters below. The code works once and expires soon.'
      ])
    })

    test('draws each line in the interface font at medium size, the numbers in the same', async () => {
      const { element } = await mount(PairingCodeBlockComponent, block())

      expect([...listOf(element).classList]).toEqual(expect.arrayContaining(['tw:list-decimal', 'tw:font-ui', 'tw:text-sm', 'tw:leading-5']))
      expect([...listOf(element).children].map(item => [item.firstElementChild.dataset.component, item.firstElementChild.dataset.font, item.firstElementChild.dataset.size]))
        .toEqual(Array(3).fill(['ui--text', 'ui', 'medium']))
    })

    test('keeps a LinkComponent placed in a line, external, with its hint', async () => {
      const { element } = await mount(PairingCodeBlockComponent, block())
      const link = listOf(element).querySelector('a')

      expect(link.dataset.component).toBe('ui--link')
      expect(link.getAttribute('href')).toBe('https://my.remarkable.com')
      expect(link.getAttribute('target')).toBe('_blank')
    })

    test('renders the code field with its CodeInput, labelled by the label and described by the caption', async () => {
      const { element } = await mount(PairingCodeBlockComponent, block())

      expect(fieldOf(element).id).toBe('pairing-code')
      expect(codeInputOf(element)).not.toBeNull()
      expect(inputOf(element).id).toBe('pairing-code-input')
      expect(element.querySelector('label').getAttribute('for')).toBe('pairing-code-input')
      expect(element.querySelector('label').textContent.trim()).toBe('Pairing code')
      expect(inputOf(element).getAttribute('autocomplete')).toBe('one-time-code')
      expect(inputOf(element).getAttribute('aria-describedby')).toBe('pairing-code-caption')
    })

    test('an inactive code, while connecting, makes the CodeInput inactive', async () => {
      const { element } = await mount(PairingCodeBlockComponent, block({ connecting: true }))

      expect(fieldOf(element).dataset.inactive).toBe('true')
      expect(codeInputOf(element).dataset.inactive).toBe('true')
      expect(element.querySelector('#pairing-code-caption')).toBeNull()
    })

    test('a danger message with invalid and touched, when the code didn\'t work, shows and marks the code invalid', async () => {
      const { element } = await mount(PairingCodeBlockComponent, block({ failure: FAILURE }))
      const message = element.querySelector('#pairing-code-validation')

      expect(message.dataset.variant).toBe('danger')
      expect(codeInputOf(element).dataset.invalid).toBe('true')
      expect(inputOf(element).getAttribute('aria-invalid')).toBe('true')
      expect(inputOf(element).getAttribute('aria-describedby')).toBe('pairing-code-validation')
    })

    test('a typed code leaves no trace in the block outside the CodeInput (SE-5)', async () => {
      const { element } = await mount(PairingCodeBlockComponent, block())
      const input = inputOf(element)
      input.value = FAKE_CODE
      input.dispatchEvent(new window.InputEvent('input', { bubbles: true, inputType: 'insertFromPaste' }))
      await nextTick()
      // the boxes hold the letters: the CodeInput keeps the code, and only it
      expect([...codeInputOf(element).querySelectorAll('[data-active]')].map(box => box.textContent).join('')).toBe(FAKE_CODE)

      const outside = element.cloneNode(true)
      outside.querySelector('[data-component="ui--code-input"]').replaceChildren()

      expect(outside.outerHTML.toLowerCase()).not.toContain(FAKE_CODE.toLowerCase())
    })

    test('refuses a block without instructions', () => {
      expect(errorFrom(() => PairingCodeBlockComponent.render({ slots: { code: code() } }))).toBeInstanceOf(ArgumentError)
      expect(errorFrom(() => PairingCodeBlockComponent.render({ slots: { instructions: [], code: code() } }))).toBeInstanceOf(ArgumentError)
    })

    test('refuses a block without the code field', () => {
      expect(errorFrom(() => PairingCodeBlockComponent.render({ slots: { instructions: instructions() } }))).toBeInstanceOf(ArgumentError)
    })

    test('renders only as a div', () => {
      expect(errorFrom(() => PairingCodeBlockComponent.render({ ...block(), tag: 'section' }))).toBeInstanceOf(ArgumentError)
    })
  })
})
