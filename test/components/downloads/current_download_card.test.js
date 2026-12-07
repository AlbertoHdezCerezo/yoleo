/**
 * @jest-environment jsdom
 */
import CurrentDownloadCard from '../../../src/components/downloads/current_download_card_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'
import { FakeResizeObserver } from '../../support/resize_observer.js'

const card = ({ values = {}, slots = {} } = {}) => ({
  values: { state: 'sending', format: 'PDF', progressText: '64%', ...values },
  slots: {
    title: 'Annual report 2025',
    link: 'example-corp.com/investors/annual-report-2025.pdf',
    state: 'Sending',
    stateFacts: '3.1 of 4.8 MB',
    progress: { values: { value: 64, label: 'Annual report 2025' } },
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

const linesOf = element => [...element.querySelectorAll('[data-component="common--list-item-description"]')]
const barOf = element => element.querySelector('[role="progressbar"]')
const percentageOf = element => barOf(element).nextElementSibling

beforeAll(() => {
  window.ResizeObserver = FakeResizeObserver
})

describe('CurrentDownloadCard', () => {
  describe('.render', () => {
    test('renders a small DocumentThumbnail with the format, the title as an h2, the link line and the state line', async () => {
      const { element } = await mount(CurrentDownloadCard, card())
      const thumbnail = element.querySelector('[data-component="common--document-thumbnail"]')
      const [link, state] = linesOf(element)

      expect(thumbnail.dataset.size).toBe('small')
      expect(thumbnail.getAttribute('data-yo-common--document-thumbnail-format-value')).toBe('PDF')
      expect(element.querySelector('h2').textContent.trim()).toBe('Annual report 2025')
      expect(link.textContent.trim()).toBe('example-corp.com/investors/annual-report-2025.pdf')
      expect(link.querySelector('[data-component="common--icon"]').getAttribute('data-yo-common--icon-name-value')).toBe('link')
      expect(state.textContent.trim()).toBe('Sending · 3.1 of 4.8 MB')
    })

    test.each([
      ['reading', 'ink', 'download-tray'],
      ['sending', 'ink', 'upload'],
      ['paused', 'muted', 'pause'],
      ['interrupted', 'attention', 'pulse']
    ])('draws the state line of a download %s in its tone, with its icon', async (state, tone, icon) => {
      const { element } = await mount(CurrentDownloadCard, card({ values: { state } }))
      const [, line] = linesOf(element)

      expect(line.dataset.tone).toBe(tone)
      expect(line.querySelector('[data-component="common--icon"]').getAttribute('data-yo-common--icon-name-value')).toBe(icon)
    })

    test('draws the plain sheet without a format', async () => {
      const { element } = await mount(CurrentDownloadCard, card({ values: { format: '' } }))
      const thumbnail = element.querySelector('[data-component="common--document-thumbnail"]')

      expect(thumbnail.getAttribute('data-yo-common--document-thumbnail-format-value')).toBe('')
    })

    test('renders the bar small, with its value, its name and the percentage as its value text', async () => {
      const { element } = await mount(CurrentDownloadCard, card())
      const bar = barOf(element)

      expect(bar.dataset.size).toBe('small')
      expect(bar.getAttribute('aria-valuenow')).toBe('64')
      expect(bar.getAttribute('aria-label')).toBe('Annual report 2025')
      expect(bar.getAttribute('aria-valuetext')).toBe('64%')
    })

    test('shows the percentage beside the bar, hidden from screen readers', async () => {
      const { element } = await mount(CurrentDownloadCard, card())

      expect(percentageOf(element).textContent.trim()).toBe('64%')
      expect(percentageOf(element).getAttribute('aria-hidden')).toBe('true')
    })

    test.each([
      ['reading', 'false'],
      ['sending', 'false'],
      ['paused', 'true'],
      ['interrupted', 'false']
    ])('pauses the bar of a download %s only when paused', async (state, paused) => {
      const { element } = await mount(CurrentDownloadCard, card({ values: { state } }))

      expect(barOf(element).dataset.paused).toBe(paused)
    })

    test('is not a live region', async () => {
      const { element } = await mount(CurrentDownloadCard, card())

      expect(element.querySelector('[aria-live], [role="status"]')).toBeNull()
    })

    test.each(['queued', 'failed', 'onYourRemarkable', 'running'])('raises an ArgumentError for a download %s', (state) => {
      expect(errorFrom(() => CurrentDownloadCard.render(card({ values: { state } })))).toBeInstanceOf(ArgumentError)
    })

    test.each(['', '  '])('raises an ArgumentError for the progress text %j', (progressText) => {
      expect(errorFrom(() => CurrentDownloadCard.render(card({ values: { progressText } })))).toBeInstanceOf(ArgumentError)
    })
  })
})
