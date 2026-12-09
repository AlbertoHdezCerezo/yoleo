/**
 * @jest-environment jsdom
 */
import { render } from 'lit-html'
import { ProgressBarSegmentComponent } from '../../../../src/lib/ui_framework/components/progress_bar_segment_component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { mount } from '../../../support/components.js'

const BASE = [
  'tw:h-full', 'tw:bg-ink', 'tw:not-first:border-l-2', 'tw:not-forced-colors:not-first:border-surface',
  'tw:not-forced-colors:group-data-[paused=true]/progress-bar:bg-ink-muted',
  'tw:forced-colors:forced-color-adjust-none', 'tw:forced-colors:bg-[CanvasText]', 'tw:forced-colors:not-first:border-[Canvas]'
]

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

describe('ProgressBarSegment', () => {
  describe('.render', () => {
    test('renders an empty span with the base classes and the default variant', async () => {
      const { element } = await mount(ProgressBarSegmentComponent, { values: { value: 64 } })

      expect(element.localName).toBe('span')
      expect(element.dataset.variant).toBe('default')
      expect([...element.classList]).toEqual(expect.arrayContaining(BASE))
      expect(element.textContent).toBe('')
    })

    test.each([
      ['success', 'tw:not-forced-colors:group-data-[paused=false]/progress-bar:bg-success'],
      ['attention', 'tw:not-forced-colors:group-data-[paused=false]/progress-bar:bg-attention'],
      ['danger', 'tw:not-forced-colors:group-data-[paused=false]/progress-bar:bg-danger']
    ])('the %s variant adds its colour behind the track not being paused', async (variant, colour) => {
      const { element } = await mount(ProgressBarSegmentComponent, { variant, values: { value: 8 } })

      expect(element.dataset.variant).toBe(variant)
      expect(element.classList).toContain(colour)
    })

    test('renders no style attribute: without Stimulus, it has no width', () => {
      const container = document.createElement('div')
      render(ProgressBarSegmentComponent.render({ values: { value: 8, max: 12 } }), container)

      expect(container.firstElementChild.hasAttribute('style')).toBe(false)
    })

    test('once connected, sets its width, value / max, through element.style', async () => {
      const { element } = await mount(ProgressBarSegmentComponent, { values: { value: 3, max: 12 } })

      expect(element.style.width).toBe('25%')
    })

    test('a missing value is refused', () => {
      const error = errorFrom(() => ProgressBarSegmentComponent.render())

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--progress-bar-segment')
    })

    test('an unknown variant is refused', () => {
      const error = errorFrom(() => ProgressBarSegmentComponent.render({ variant: 'info', values: { value: 8 } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--progress-bar-segment')
    })
  })

  describe('#valueValue', () => {
    test('a new value changes the width', async () => {
      const { element, component } = await mount(ProgressBarSegmentComponent, { values: { value: 64 } })

      component.valueValue = 80
      await nextTick()

      expect(element.style.width).toBe('80%')
    })
  })

  describe('#maxValue', () => {
    test('a new max changes the width', async () => {
      const { element, component } = await mount(ProgressBarSegmentComponent, { values: { value: 3 } })

      component.maxValue = 12
      await nextTick()

      expect(element.style.width).toBe('25%')
    })
  })
})
