/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { FeatureDemoComponent } from '../../../landing_page/components/feature_demo_component.js'
import { mountOnPage, prefersReducedMotion } from '../../support/landing_page.js'

const stepOf = element => Number(element.getAttribute('data-yo-webpage--feature-demo-step-value') ?? 0)
const folderOf = element => element.querySelector('[aria-haspopup="tree"]').textContent.trim()
const treeOf = element => element.querySelector('[data-component="ui--folder-picker"][data-presentation="tree"]')
const downloadAgainOf = element => element.querySelector('[data-yo-ui--icon-button-label-value="Download again"]')
const sectionOf = element => element.querySelector('main h1').textContent.trim()
const downloadsCountOf = element => element.querySelector('nav [id$="-counter"]')?.textContent.trim() ?? null

beforeEach(() => prefersReducedMotion(false))

describe('FeatureDemo', () => {
  describe('.render', () => {
    test('is inert, so nothing in it is reached or read out', async () => {
      const { element } = await mountOnPage(FeatureDemoComponent, { id: 'demo', demo: 'privacy' })

      expect(element.hasAttribute('inert')).toBe(true)
    })

    test('download, ready: the link widget\'s card, in /YoLeo', async () => {
      const { element } = await mountOnPage(FeatureDemoComponent, { id: 'demo', demo: 'download' })

      expect(element.querySelector('[data-component="new-download--widget-card"]')).not.toBeNull()
      expect(folderOf(element)).toBe('/YoLeo')
      expect(treeOf(element)).toBeNull()
    })

    test('download, choosing and chosen: the folders open over the card, then Papers selected', async () => {
      const choosing = (await mountOnPage(FeatureDemoComponent, { id: 'choosing', demo: 'download', values: { step: 1 } })).element
      const chosen = (await mountOnPage(FeatureDemoComponent, { id: 'chosen', demo: 'download', values: { step: 2 } })).element
      const selectedIn = element => treeOf(element).querySelector('[aria-selected="true"]').id

      expect(selectedIn(choosing)).toBe('choosing-picker-folder-yoleo')
      expect(selectedIn(chosen)).toBe('chosen-picker-folder-yoleo-papers')
    })

    test('download, started: the outcome, in /YoLeo/Papers', async () => {
      const { element } = await mountOnPage(FeatureDemoComponent, { id: 'demo', demo: 'download', values: { step: 5 } })
      const outcome = element.querySelector('[data-component="new-download--download-outcome"]')

      expect(outcome.textContent).toContain('Download started')
      expect(outcome.textContent).toContain('/YoLeo/Papers')
    })

    test('history, gone: the popup on Documents, a document just downloaded and one gone from the tablet with Download again', async () => {
      const { element } = await mountOnPage(FeatureDemoComponent, { id: 'demo', demo: 'history' })

      expect(sectionOf(element)).toBe('Documents')
      expect(element.querySelector('#demo-attention').textContent).toContain('Sent just now')
      expect(element.querySelector('#demo-skimming').textContent).toContain('Sent 3 Dec')
      expect(element.querySelector('#demo-skimming').contains(downloadAgainOf(element))).toBe(true)
    })

    test('history, downloading: the download counted on the rail', async () => {
      const { element } = await mountOnPage(FeatureDemoComponent, { id: 'demo', demo: 'history', values: { step: 1 } })

      expect(sectionOf(element)).toBe('Documents')
      expect(downloadsCountOf(element)).toBe('1')
    })

    test('history, restored: the document back on the reMarkable, with no Download again', async () => {
      const { element } = await mountOnPage(FeatureDemoComponent, { id: 'demo', demo: 'history', values: { step: 2 } })

      expect(element.querySelector('#demo-skimming').textContent).toContain('/YoLeo/Essays')
      expect(element.querySelector('#demo-skimming').textContent).toContain('Sent just now')
      expect(downloadAgainOf(element)).toBeNull()
      expect(downloadsCountOf(element)).toBeNull()
    })

    test('privacy: the way from the website, through your browser, to reMarkable, and nowhere else', async () => {
      const { element } = await mountOnPage(FeatureDemoComponent, { id: 'demo', demo: 'privacy' })

      expect([...element.querySelectorAll('h4')].map(heading => heading.textContent.trim())).toEqual(['The website', 'Your browser', 'reMarkable'])
      expect(element.textContent).toContain('Nowhere else')
      expect(element.textContent).toContain('No YoLeo server')
      expect(element.textContent).toContain('No other clouds')
    })

    test('upcoming, page: web pages to documents, a web page with its menus and ads', async () => {
      const { element } = await mountOnPage(FeatureDemoComponent, { id: 'demo', demo: 'upcoming' })

      expect(element.querySelector('h4').textContent.trim()).toBe('Web pages to documents')
      expect(element.textContent).toContain('A web page, with its menus and ads')
      expect(element.textContent).not.toContain('PDF')
    })

    test('upcoming, downloading: the document, a PDF, on its way to the reMarkable', async () => {
      const { element } = await mountOnPage(FeatureDemoComponent, { id: 'demo', demo: 'upcoming', values: { step: 3 } })

      expect(element.textContent).toContain('PDF')
      expect(element.textContent).toContain('Downloading to your reMarkable')
    })
  })

  describe('#connect', () => {
    beforeEach(() => jest.useFakeTimers())
    afterEach(() => jest.useRealTimers())

    test('plays the steps one after the other, each for its time, back to the first after the last', async () => {
      const { element } = await mountOnPage(FeatureDemoComponent, { id: 'demo', demo: 'history' })

      await jest.advanceTimersByTimeAsync(3199)
      expect(stepOf(element)).toBe(0)
      await jest.advanceTimersByTimeAsync(1)
      expect(stepOf(element)).toBe(1)
      expect(downloadsCountOf(element)).toBe('1')
      await jest.advanceTimersByTimeAsync(1800 + 3400)
      expect(stepOf(element)).toBe(0)
      expect(downloadAgainOf(element)).not.toBeNull()
    })

    test('with reduced motion, shows the still step and plays nothing', async () => {
      prefersReducedMotion(true)
      const { element } = await mountOnPage(FeatureDemoComponent, { id: 'demo', demo: 'download' })
      await jest.advanceTimersByTimeAsync(0)

      expect(stepOf(element)).toBe(2)
      expect(treeOf(element)).not.toBeNull()
      await jest.advanceTimersByTimeAsync(60000)
      expect(stepOf(element)).toBe(2)
    })

    test('the privacy demo has no steps to play', async () => {
      const { element } = await mountOnPage(FeatureDemoComponent, { id: 'demo', demo: 'privacy' })

      await jest.advanceTimersByTimeAsync(20000)
      expect(stepOf(element)).toBe(0)
    })
  })

  describe('#disconnect', () => {
    beforeEach(() => jest.useFakeTimers())
    afterEach(() => jest.useRealTimers())

    test('stops the loop', async () => {
      const { element } = await mountOnPage(FeatureDemoComponent, { id: 'demo', demo: 'download' })

      element.remove()
      await jest.advanceTimersByTimeAsync(20000)

      expect(stepOf(element)).toBe(0)
    })
  })
})
