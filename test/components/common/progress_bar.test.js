/**
 * @jest-environment jsdom
 */
import * as Common from '../../../src/components/common/index.js'
import ProgressBar from '../../../src/components/common/progress_bar_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'

const TRACK = [
  'tw:group/progress-bar', 'tw:relative', 'tw:flex', 'tw:w-full', 'tw:overflow-hidden', 'tw:bg-track',
  'tw:forced-colors:border', 'tw:forced-colors:border-[CanvasText]'
]
const HEIGHTS = ['tw:h-1', 'tw:h-2', 'tw:h-3']
const OUTLINED = ['tw:data-[outlined=true]:h-2.5', 'tw:data-[outlined=true]:bg-surface', 'tw:border', 'tw:border-edge']
const SEGMENT = '[data-component="common--progress-bar-segment"]'

const BATCH = {
  size: 'large',
  values: { value: 9, max: 12, label: 'Moving 12 documents', valueText: '8 moved, 1 failed, 3 to go' },
  slots: {
    segments: [
      { variant: 'success', values: { value: 8 } },
      { variant: 'danger', values: { value: 1 } }
    ]
  }
}

// Stimulus reports value changes from a MutationObserver; the segment's own change follows the bar's render.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

describe('ProgressBar', () => {
  describe('.render', () => {
    test('renders a named progressbar track with one ink segment as wide as the value', async () => {
      const { element } = await mount(ProgressBar, { values: { value: 64, label: 'Sending' } })
      const segments = element.querySelectorAll(SEGMENT)

      expect(element.localName).toBe('div')
      expect(element.getAttribute('role')).toBe('progressbar')
      expect(element.getAttribute('aria-label')).toBe('Sending')
      expect(element.getAttribute('aria-valuemin')).toBe('0')
      expect(element.getAttribute('aria-valuemax')).toBe('100')
      expect(element.getAttribute('aria-valuenow')).toBe('64')
      expect(element.hasAttribute('aria-valuetext')).toBe(false)
      expect(element.dataset).toMatchObject({ size: 'medium', outlined: 'false', paused: 'false', indeterminate: 'false' })
      expect([...element.classList]).toEqual(expect.arrayContaining([...TRACK, 'tw:h-2']))
      expect(segments).toHaveLength(1)
      expect(segments[0].localName).toBe('span')
      expect(segments[0].dataset.variant).toBe('default')
      expect(segments[0].classList).toContain('tw:bg-ink')
      expect(segments[0].style.width).toBe('64%')
    })

    test('is not focusable and not a live region', async () => {
      const { element } = await mount(ProgressBar, { values: { value: 64, label: 'Sending' } })

      expect(element.hasAttribute('tabindex')).toBe(false)
      expect(element.hasAttribute('aria-live')).toBe(false)
    })

    test.each([
      ['small', 'tw:h-1'],
      ['medium', 'tw:h-2'],
      ['large', 'tw:h-3']
    ])('the %s size sets its data-size and adds only its height', async (size, height) => {
      const { element } = await mount(ProgressBar, { size, values: { value: 64, label: 'Sending' } })

      expect(element.dataset.size).toBe(size)
      expect(element.classList).toContain(height)
      HEIGHTS.filter(name => name !== height).forEach(name => expect(element.classList).not.toContain(name))
    })

    test('outlined adds its height, fill and ink edge behind data-outlined', async () => {
      const { element } = await mount(ProgressBar, { outlined: true, values: { value: 64, label: 'Sending' } })

      expect(element.dataset.outlined).toBe('true')
      expect([...element.classList]).toEqual(expect.arrayContaining(OUTLINED))
    })

    test('not outlined adds none of those classes', async () => {
      const { element } = await mount(ProgressBar, { values: { value: 64, label: 'Sending' } })

      OUTLINED.forEach(name => expect(element.classList).not.toContain(name))
    })

    test.each(['small', 'large'])('outlined with the %s size is refused', (size) => {
      const error = errorFrom(() => ProgressBar.render({ size, outlined: true, values: { value: 64, label: 'Sending' } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--progress-bar')
    })

    test('paused sets data-paused on the track, which mutes the segments, and keeps the value', async () => {
      const { element } = await mount(ProgressBar, { paused: true, values: { value: 38, label: 'Paused' } })
      const segment = element.querySelector(SEGMENT)

      expect(element.dataset.paused).toBe('true')
      expect(element.getAttribute('aria-valuenow')).toBe('38')
      expect(segment.classList).toContain('tw:not-forced-colors:group-data-[paused=true]/progress-bar:bg-ink-muted')
      expect(segment.style.width).toBe('38%')
    })

    test('indeterminate leaves out the value and slides one 40% bar along the track', async () => {
      const { element } = await mount(ProgressBar, { indeterminate: true, values: { label: 'Waiting for its turn to send' } })
      const bar = element.firstElementChild

      expect(element.dataset.indeterminate).toBe('true')
      expect(element.getAttribute('aria-label')).toBe('Waiting for its turn to send')
      expect(element.hasAttribute('aria-valuenow')).toBe(false)
      expect(element.hasAttribute('aria-valuemin')).toBe(false)
      expect(element.hasAttribute('aria-valuemax')).toBe(false)
      expect(element.querySelector(SEGMENT)).toBeNull()
      expect(element.children).toHaveLength(1)
      expect([...bar.classList]).toEqual(expect.arrayContaining([
        'tw:w-2/5', 'tw:bg-ink', 'tw:animate-yo-indeterminate',
        'tw:forced-colors:forced-color-adjust-none', 'tw:forced-colors:bg-[CanvasText]'
      ]))
    })

    test('segments render one segment each, in order, with its variant and its width of the max', async () => {
      const { element } = await mount(ProgressBar, BATCH)
      const segments = [...element.querySelectorAll(SEGMENT)]

      expect(element.getAttribute('aria-valuenow')).toBe('9')
      expect(element.getAttribute('aria-valuemax')).toBe('12')
      expect(segments.map(segment => segment.dataset.variant)).toEqual(['success', 'danger'])
      expect(segments.map(segment => segment.style.width)).toEqual([`${(8 / 12) * 100}%`, `${(1 / 12) * 100}%`])
    })

    test('valueText gives screen readers the words', async () => {
      const { element } = await mount(ProgressBar, BATCH)

      expect(element.getAttribute('aria-valuetext')).toBe('8 moved, 1 failed, 3 to go')
    })

    test.each([
      ['segments without valueText', { values: { value: 8, max: 12, label: 'Moving' }, slots: BATCH.slots }],
      ['a missing label', { values: { value: 64 } }],
      ['an empty label', { values: { value: 64, label: '' } }],
      ['a blank label', { values: { value: 64, label: '  ' } }],
      ['a negative value', { values: { value: -1, label: 'Sending' } }],
      ['a value above max', { values: { value: 13, max: 12, label: 'Moving' } }]
    ])('%s is refused', (_, args) => {
      const error = errorFrom(() => ProgressBar.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--progress-bar')
    })

    // The framework renders a typed slot as its component, so the segment is the one that refuses them.
    test.each([
      ['an unknown value', [{ values: { count: 8 } }]],
      ['text', ['8 moved']],
      ['an unknown variant', [{ variant: 'info', values: { value: 8 } }]]
    ])('segments with %s are refused', (_, segments) => {
      const error = errorFrom(() => ProgressBar.render({ ...BATCH, slots: { segments } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--progress-bar-segment')
    })
  })

  describe('#valueValue', () => {
    test('a new value changes the width and aria-valuenow, on the same element', async () => {
      const { element, component } = await mount(ProgressBar, { values: { value: 64, label: 'Sending' } })
      const segment = element.querySelector(SEGMENT)

      component.valueValue = 80
      await nextTick()

      expect(element.getAttribute('aria-valuenow')).toBe('80')
      expect(element.querySelector(SEGMENT)).toBe(segment)
      expect(segment.style.width).toBe('80%')
    })
  })

  describe('Common index', () => {
    test('exports ProgressBar, and not its segment', () => {
      expect(Common.ProgressBar).toBe(ProgressBar)
      expect(Common).not.toHaveProperty('ProgressBarSegment')
    })
  })
})
