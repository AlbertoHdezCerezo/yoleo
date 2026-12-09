/**
 * @jest-environment jsdom
 */
import { render } from 'lit-html'
import { SetupStepsController } from '../../../src/components/pairing/setup_steps_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'

const FIRST = { current: 1, total: 3, title: 'Step 1 of 3 · Pairing code' }
const LAST = { current: 3, total: 3, title: 'Step 3 of 3 · Done' }

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const eyebrowOf = element => element.querySelector('[data-controller="yo-common--eyebrow"]')
const barOf = element => element.querySelector('[data-controller="yo-common--progress-bar"]')
const segmentsOf = element => [...element.querySelectorAll('[data-controller="yo-common--progress-bar-segment"]')]
const isFilled = segment => segment.classList.contains('tw:bg-ink')

describe('SetupSteps', () => {
  describe('.render', () => {
    test('renders a column with the title in a p Eyebrow, then the bar', async () => {
      const { element } = await mount(SetupStepsController, { values: FIRST })
      const [eyebrow, bar] = element.children

      expect(element.localName).toBe('div')
      expect(element.dataset.component).toBe('pairing--setup-steps')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:flex', 'tw:flex-col', 'tw:gap-3']))
      expect(eyebrow).toBe(eyebrowOf(element))
      expect(eyebrow.localName).toBe('p')
      expect(eyebrow.textContent.trim()).toBe('Step 1 of 3 · Pairing code')
      expect(bar).toBe(barOf(element))
    })

    test('the bar is small, 6px high, and has one segment per step', async () => {
      const { element } = await mount(SetupStepsController, { values: { ...FIRST, total: 4, title: 'Step 1 of 4 · Pairing code' } })
      const bar = barOf(element)

      expect(bar.dataset.size).toBe('small')
      expect(bar.classList.contains('tw:h-1.5')).toBe(true)
      expect(bar.classList.contains('tw:h-1')).toBe(false)
      expect(segmentsOf(element)).toHaveLength(4)
    })

    test.each([
      ['the first step', FIRST, [true, false, false]],
      ['the second step', { current: 2, total: 3, title: 'Step 2 of 3 · Second step' }, [true, true, false]],
      ['the last step', LAST, [true, true, true]]
    ])('on %s, fills the steps reached and leaves the others on the track', async (_, values, filled) => {
      const { element } = await mount(SetupStepsController, { values })

      expect(segmentsOf(element).map(isFilled)).toEqual(filled)
    })

    test('a step not reached keeps no fill in forced colours either', async () => {
      const { element } = await mount(SetupStepsController, { values: FIRST })
      const [reached, notReached] = segmentsOf(element)

      expect(reached.classList.contains('tw:forced-colors:bg-[CanvasText]')).toBe(true)
      expect(notReached.classList.contains('tw:forced-colors:bg-[CanvasText]')).toBe(false)
    })

    test('each segment is one step of the bar', async () => {
      const { element } = await mount(SetupStepsController, { values: FIRST })

      expect(segmentsOf(element).map(segment => segment.style.width)).toEqual(['33.33333333333333%', '33.33333333333333%', '33.33333333333333%'])
    })

    test('hides the bar from screen readers: the eyebrow says the step in words', async () => {
      const { element } = await mount(SetupStepsController, { values: FIRST })

      expect(barOf(element).getAttribute('aria-hidden')).toBe('true')
    })

    test.each([
      ['below 1', { current: 0 }],
      ['above total', { current: 4 }],
      ['left out', { current: undefined }]
    ])('refuses a current step %s', (_, current) => {
      const error = errorFrom(() => SetupStepsController.render({ values: { ...FIRST, ...current } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-pairing--setup-steps')
    })

    test('refuses an empty title, through the bar\'s label', () => {
      // the bar is rendered with the template, so the error comes when lit draws it
      const error = errorFrom(() => render(SetupStepsController.render({ values: { ...FIRST, title: ' ' } }), document.createElement('div')))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--progress-bar')
    })

    test('refuses a tag other than div', () => {
      const error = errorFrom(() => SetupStepsController.render({ tag: 'section', values: FIRST }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-pairing--setup-steps')
    })
  })
})
