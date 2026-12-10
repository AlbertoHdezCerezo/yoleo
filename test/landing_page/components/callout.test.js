/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import * as Webpage from '../../../landing_page/components/index.js'
import { CalloutComponent } from '../../../landing_page/components/callout_component.js'
import * as Ui from '../../../src/lib/ui_framework/components/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'

const STEP = 'Step 2 of 5'
const TITLE = 'The card opens where you read'
const TEXT = 'YoLeo reads the document first: its title, size and pages.'
const SLOTS = { step: STEP, title: TITLE, default: TEXT, action: 'Next' }

const arrowOf = element => element.firstElementChild
const paragraphsOf = element => [...element.querySelectorAll('p')]

// the components' identifiers, which rendering them needs
beforeAll(() => register(new Application(), { Ui, Webpage }))

describe('Callout', () => {
  describe('.render', () => {
    test('renders an ink div with the arrow, the step count, the title, the text and the action, in that order', async () => {
      const { element } = await mount(CalloutComponent, { id: 'callout', slots: SLOTS })

      expect(element.localName).toBe('div')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:relative', 'tw:bg-ink', 'tw:text-on-ink', 'tw:md:w-80']))
      expect(arrowOf(element).getAttribute('aria-hidden')).toBe('true')
      expect(paragraphsOf(element).map(paragraph => paragraph.textContent.trim())).toEqual([STEP, TITLE, TEXT])
      expect(paragraphsOf(element)[0].dataset.controller).toBe('yo-ui--eyebrow')
      expect(paragraphsOf(element).slice(1).map(paragraph => paragraph.dataset.controller)).toEqual(['yo-ui--text', 'yo-ui--text'])
      expect(element.querySelector('button').textContent.trim()).toBe('Next')
    })

    test('is a group named by its step count and title', async () => {
      const { element } = await mount(CalloutComponent, { id: 'callout', slots: SLOTS })

      expect(element.getAttribute('role')).toBe('group')
      expect(element.getAttribute('aria-labelledby')).toBe('callout-step callout-title')
      expect(element.querySelector('#callout-step').textContent.trim()).toBe(STEP)
      expect(element.querySelector('#callout-title').textContent.trim()).toBe(TITLE)
    })

    test('switches the words\' own tones off for the bubble\'s', async () => {
      const { element } = await mount(CalloutComponent, { slots: SLOTS })

      paragraphsOf(element).forEach(paragraph => {
        expect(paragraph.classList).toContain('tw:text-on-ink')
        expect(paragraph.classList).not.toContain('tw:text-ink')
        expect(paragraph.classList).not.toContain('tw:text-hint')
      })
    })

    test('without a step count, is named by its title alone', async () => {
      const { element } = await mount(CalloutComponent, { id: 'callout', slots: { title: TITLE, default: TEXT } })

      expect(element.getAttribute('aria-labelledby')).toBe('callout-title')
      expect(paragraphsOf(element).map(paragraph => paragraph.textContent.trim())).toEqual([TITLE, TEXT])
      expect(element.querySelector('button, a')).toBeNull()
    })

    test('puts the arrow on the left by default', async () => {
      const { element } = await mount(CalloutComponent, { slots: SLOTS })

      expect(element.dataset.arrow).toBe('left')
    })

    test('puts the arrow on the right', async () => {
      const { element } = await mount(CalloutComponent, { arrow: 'right', slots: SLOTS })

      expect(element.dataset.arrow).toBe('right')
    })

    test('puts the arrow on top, for a callout under its target', async () => {
      const { element } = await mount(CalloutComponent, { arrow: 'up', slots: SLOTS })

      expect(element.dataset.arrow).toBe('up')
    })

    test('renders a Button as a link to somewhere else', async () => {
      const { element } = await mount(CalloutComponent, {
        slots: { ...SLOTS, action: { tag: 'a', attributes: { href: '#install' }, slots: { default: 'Get YoLeo' } } }
      })

      const link = element.querySelector('a')
      expect(link.dataset.controller).toBe('yo-ui--button')
      expect(link.getAttribute('href')).toBe('#install')
    })

    test('refuses an arrow on another side', async () => {
      await expect(mount(CalloutComponent, { arrow: 'down', slots: SLOTS })).rejects.toThrow(ArgumentError)
    })

    test('refuses a missing title', async () => {
      await expect(mount(CalloutComponent, { slots: { default: TEXT } })).rejects.toThrow(ArgumentError)
    })

    test('refuses a missing text', async () => {
      await expect(mount(CalloutComponent, { slots: { title: TITLE } })).rejects.toThrow(ArgumentError)
    })
  })
})
