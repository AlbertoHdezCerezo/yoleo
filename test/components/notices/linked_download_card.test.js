/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { LinkedDownloadCardController } from '../../../src/components/notices/linked_download_card_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import * as Components from '../../../src/components/index.js'

const card = ({ values = {}, slots = {} } = {}) => ({
  values: { state: 'failed', ...values },
  slots: {
    title: 'Quarterly letter, Q3',
    link: 'letters.example.org/2026/q3/quarterly-letter.pdf',
    state: 'Failed',
    stateFacts: '2 attempts',
    ...slots
  }
})

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const cardOf = element => element.querySelector('[data-component="common--card"]')
const thumbnailOf = element => element.querySelector('[data-component="common--document-thumbnail"]')
const titleOf = element => thumbnailOf(element).nextElementSibling.firstElementChild
const linesOf = element => [...element.querySelectorAll('[data-component="common--list-item-description"]')]
const iconOf = line => line.querySelector('svg').getAttribute('data-yo-common--icon-name-value')
const wordsOf = line => line.textContent.replace(/\s+/g, ' ').trim()

describe('LinkedDownloadCard', () => {
  // render() needs the component's identifier, which registering gives it.
  beforeAll(() => {
    register(new Application(), Components)
  })

  describe('constructor', () => {
    test('refuses a state downloads do not have', () => {
      expect(errorFrom(() => LinkedDownloadCardController.render(card({ values: { state: 'sent' } })))).toBeInstanceOf(ArgumentError)
    })

    test.each(['title', 'link', 'state'])('refuses a card without its %s', (name) => {
      const args = card()
      const { [name]: _, ...slots } = args.slots

      expect(errorFrom(() => LinkedDownloadCardController.render({ ...args, slots }))).toBeInstanceOf(ArgumentError)
    })
  })

  describe('.render', () => {
    test('renders a plain div Card, its element adding no box of its own', async () => {
      const { element } = await mount(LinkedDownloadCardController, card())

      expect(element.classList).toContain('tw:contents')
      expect(cardOf(element).localName).toBe('div')
      expect(cardOf(element).dataset.padding).toBe('normal')
      expect(cardOf(element).querySelector('h2, h3, h4')).toBeNull()
    })

    test('renders an xsmall thumbnail, the sheet by default, hidden from screen readers', async () => {
      const { element } = await mount(LinkedDownloadCardController, card())

      expect(thumbnailOf(element).dataset.size).toBe('xsmall')
      expect(thumbnailOf(element).getAttribute('data-yo-common--document-thumbnail-format-value')).toBe('')
      expect(thumbnailOf(element).getAttribute('aria-hidden')).toBe('true')
    })

    test('renders the title as a large Text in the content font, on one line', async () => {
      const { element } = await mount(LinkedDownloadCardController, card())

      expect(titleOf(element).textContent.trim()).toBe('Quarterly letter, Q3')
      expect(titleOf(element).dataset).toEqual(expect.objectContaining({ font: 'content', size: 'large', truncate: 'oneLine' }))
    })

    test('renders the link line, led by the link icon and cut at the end', async () => {
      const { element } = await mount(LinkedDownloadCardController, card())
      const [link] = linesOf(element)

      expect(iconOf(link)).toBe('link')
      expect(link.dataset.wrap).toBe('false')
      expect(wordsOf(link)).toBe('letters.example.org/2026/q3/quarterly-letter.pdf')
    })

    test.each([
      ['failed', 'danger', 'no-access'],
      ['interrupted', 'attention', 'pulse'],
      ['onYourRemarkable', 'success', 'check'],
      ['queued', 'muted', 'clock']
    ])('a %s download has a %s state line led by the %s icon, as StateLabel says', async (state, tone, icon) => {
      const { element } = await mount(LinkedDownloadCardController, card({ values: { state } }))
      const [, stateLine] = linesOf(element)

      expect(stateLine.dataset.tone).toBe(tone)
      expect(iconOf(stateLine)).toBe(icon)
    })

    test('is a queued download by default', async () => {
      const args = card()
      const { element } = await mount(LinkedDownloadCardController, { ...args, values: {} })

      expect(linesOf(element)[1].dataset.tone).toBe('muted')
    })

    test('the format turns the thumbnail into the format tile', async () => {
      const { element } = await mount(LinkedDownloadCardController, card({ values: { format: 'EPUB' } }))

      expect(thumbnailOf(element).getAttribute('data-yo-common--document-thumbnail-format-value')).toBe('EPUB')
      expect(thumbnailOf(element).textContent.trim()).toBe('EPUB')
    })

    test('the state\'s facts follow its word', async () => {
      const { element } = await mount(LinkedDownloadCardController, card())

      expect(wordsOf(linesOf(element)[1])).toBe('Failed · 2 attempts')
    })

    test('without facts, the state\'s word stands alone', async () => {
      const { element } = await mount(LinkedDownloadCardController, card({ slots: { stateFacts: undefined } }))

      expect(wordsOf(linesOf(element)[1])).toBe('Failed')
    })
  })
})
