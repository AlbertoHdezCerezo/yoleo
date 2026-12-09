/**
 * @jest-environment jsdom
 */
import { DownloadChecksComponent } from '../../../../src/app/components/new_download/download_checks_component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { mount } from '../../../support/components.js'

const LABEL = 'Things to check'
const TOO_LARGE = { tone: 'danger', slots: { title: 'Larger than your limit for arxiv.org', default: '48 MB; the limit is 20 MB.' } }
const SENT_BEFORE = { slots: { title: 'You sent this before', default: 'On 12 November 2026, to /YoLeo/Papers.' } }

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const listOf = element => element.firstElementChild

describe('DownloadChecks', () => {
  describe('.render', () => {
    test('renders a status region named by its label, holding a list with one item per check, in order', async () => {
      const { element } = await mount(DownloadChecksComponent, { values: { label: LABEL }, slots: { checks: [TOO_LARGE, SENT_BEFORE] } })

      expect(element.localName).toBe('div')
      expect(element.getAttribute('role')).toBe('status')
      expect(element.getAttribute('aria-label')).toBe(LABEL)
      expect(element.children).toHaveLength(1)
      expect(listOf(element).localName).toBe('ul')
      expect([...listOf(element).children].map(item => [item.localName, item.dataset.controller, item.dataset.tone])).toEqual([
        ['li', 'yo-new-download--download-check', 'danger'],
        ['li', 'yo-new-download--download-check', 'attention']
      ])
      expect([...listOf(element).children].map(item => item.textContent.replace(/\s+/g, ' ').trim())).toEqual([
        'Larger than your limit for arxiv.org 48 MB; the limit is 20 MB.',
        'You sent this before On 12 November 2026, to /YoLeo/Papers.'
      ])
    })

    test('draws a box on the surface colour, with a line between two checks', async () => {
      const { element } = await mount(DownloadChecksComponent, { values: { label: LABEL }, slots: { checks: [SENT_BEFORE] } })

      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:border', 'tw:border-line', 'tw:bg-surface']))
      expect([...listOf(element).classList]).toEqual(expect.arrayContaining(['tw:list-none', 'tw:divide-y', 'tw:divide-line']))
    })

    test('renders only as a div', () => {
      expect(errorFrom(() => DownloadChecksComponent.render({ tag: 'ul', values: { label: LABEL }, slots: { checks: [SENT_BEFORE] } }))).toBeInstanceOf(ArgumentError)
    })

    test('refuses a box without a label', () => {
      expect(errorFrom(() => DownloadChecksComponent.render({ slots: { checks: [SENT_BEFORE] } }))).toBeInstanceOf(ArgumentError)
    })

    test('refuses a box without checks', () => {
      expect(errorFrom(() => DownloadChecksComponent.render({ values: { label: LABEL } }))).toBeInstanceOf(ArgumentError)
      expect(errorFrom(() => DownloadChecksComponent.render({ values: { label: LABEL }, slots: { checks: [] } }))).toBeInstanceOf(ArgumentError)
    })

    test.each([
      ['title', { slots: { default: 'On 12 November 2026, to /YoLeo/Papers.' } }],
      ['sentence', { slots: { title: 'You sent this before' } }]
    ])('refuses a check without its %s', (_, check) => {
      expect(errorFrom(() => DownloadChecksComponent.render({ values: { label: LABEL }, slots: { checks: [check] } }))).toBeInstanceOf(ArgumentError)
    })
  })
})
