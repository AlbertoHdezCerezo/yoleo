/**
 * @jest-environment jsdom
 */
import { render } from 'lit-html'
import DownloadAttempt from '../../../src/components/downloads/download_attempt_controller.js'
import { html } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'
import { FakeResizeObserver } from '../../support/resize_observer.js'

const step = (title, extra) => ({
  slots: {
    default: title,
    leadingVisual: { values: { name: 'globe' } },
    descriptions: [{ tone: 'success', slots: { state: 'Done', default: '11:02:07 · 2 s' } }],
    extra: html`<p class="extra">${extra}</p>`
  }
})

const STEPS = [step('Read the page', 'read log'), step('Download the file', 'download log')]
const NOT_REACHED = { slots: { default: 'Check the document, send it', descriptions: [{ slots: { default: '2 steps not reached yet' } }] } }

const attempt = ({ values = {}, slots = {} } = {}) => ({
  id: 'attempt-1',
  values: { state: 'reading', open: true, showLabel: 'Show steps', hideLabel: 'Hide steps', ...values },
  slots: {
    heading: 'Attempt 1',
    state: 'Downloading',
    time: 'Today, 11:41 · 9 s so far',
    summary: '1 done, on step 2 of 4',
    steps: STEPS,
    ...slots
  }
})

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const labelOf = element => element.querySelector('[data-component="common--label"]')
const foldRowOf = element => element.querySelector('header + button')
const stepsOf = element => element.querySelector('ul')
const rowsOf = element => [...(stepsOf(element)?.children ?? [])]
const stepButtonOf = row => row.querySelector('button[aria-expanded]')
const expandedOf = element => rowsOf(element).map(row => stepButtonOf(row)?.getAttribute('aria-expanded') ?? null)
const extrasOf = element => rowsOf(element).map(row => row.querySelector('.extra')?.textContent ?? null)
// the card's own, not the fold row Button's
const liveRegionOf = element => element.querySelector(':scope > [aria-live="polite"]')

/** What the parent renders next: the same container, with new arguments. */
const rerender = async (element, args) => {
  render(DownloadAttempt.render(args), element.parentElement)
  await nextTick()
}

beforeAll(() => {
  window.ResizeObserver = FakeResizeObserver
})

describe('DownloadAttempt', () => {
  describe('.render', () => {
    test('renders an article named by its heading, with its state, time and summary', async () => {
      const { element } = await mount(DownloadAttempt, attempt())
      const heading = element.querySelector('h3')

      expect(element.localName).toBe('article')
      expect(element.getAttribute('aria-labelledby')).toBe(heading.id)
      expect(heading.textContent.trim()).toBe('Attempt 1')
      expect(labelOf(element).textContent.trim()).toBe('Downloading')
      expect(element.querySelector('header').textContent).toContain('Today, 11:41 · 9 s so far')
      expect(foldRowOf(element).textContent).toContain('1 done, on step 2 of 4')
    })

    test.each([
      ['reading', 'emphasis', 'false', 'download-tray'],
      ['sending', 'emphasis', 'false', 'upload'],
      ['paused', 'default', 'false', 'pause'],
      ['interrupted', 'attention', 'false', 'pulse'],
      ['cancelled', 'default', 'false', 'square'],
      ['failed', 'danger', 'true', 'no-access'],
      ['onYourRemarkable', 'success', 'true', 'check']
    ])('a %s attempt has a %s Label, solid %s, led by the %s icon, as StateLabel says', async (state, variant, solid, icon) => {
      const { element } = await mount(DownloadAttempt, attempt({ values: { state } }))
      const label = labelOf(element)

      expect(label.dataset.variant).toBe(variant)
      expect(label.dataset.solid).toBe(solid)
      expect(label.querySelector('svg').getAttribute('data-yo-common--icon-name-value')).toBe(icon)
    })

    test('renders the heading at the level given', async () => {
      const { element } = await mount(DownloadAttempt, attempt({ values: { headingTag: 'h4' } }))

      expect(element.querySelector('h4').textContent.trim()).toBe('Attempt 1')
    })

    test('renders the details as a small DescriptionList in the header', async () => {
      const details = { slots: { items: [{ slots: { term: 'Folder', default: '/YoLeo' } }] } }
      const { element } = await mount(DownloadAttempt, attempt({ slots: { details } }))
      const list = element.querySelector('header dl')

      expect(list.dataset.size).toBe('small')
      expect(list.querySelector('dt').textContent).toBe('Folder')
    })

    test('renders the progress with its words beside it, which the bar also says', async () => {
      const progress = { values: { value: 38, label: 'Attempt 1' } }
      const { element } = await mount(DownloadAttempt, attempt({ values: { progressText: '38% · step 2 of 4' }, slots: { progress } }))
      const bar = element.querySelector('header [role="progressbar"]')

      expect(bar.getAttribute('aria-valuenow')).toBe('38')
      expect(bar.getAttribute('aria-valuetext')).toBe('38% · step 2 of 4')
      expect(bar.dataset.paused).toBe('false')
      expect(bar.nextElementSibling.textContent).toBe('38% · step 2 of 4')
      expect(bar.nextElementSibling.getAttribute('aria-hidden')).toBe('true')
    })

    test('draws a paused attempt\'s bar paused', async () => {
      const progress = { values: { value: 45, label: 'Attempt 1' } }
      const { element } = await mount(DownloadAttempt, attempt({ values: { state: 'paused', progressText: '45%' }, slots: { progress } }))

      expect(element.querySelector('[role="progressbar"]').dataset.paused).toBe('true')
    })

    test('when open, the fold row hides the steps it controls', async () => {
      const { element } = await mount(DownloadAttempt, attempt())
      const button = foldRowOf(element)

      expect(button.getAttribute('aria-expanded')).toBe('true')
      expect(button.getAttribute('aria-controls')).toBe(stepsOf(element).id)
      expect(button.textContent).toContain('Hide steps')
    })

    test('when folded, the fold row shows the steps, and there are none', async () => {
      const { element } = await mount(DownloadAttempt, attempt({ values: { open: false } }))
      const button = foldRowOf(element)

      expect(button.getAttribute('aria-expanded')).toBe('false')
      expect(button.getAttribute('aria-controls')).toBeNull()
      expect(button.textContent).toContain('Show steps')
      expect(stepsOf(element)).toBeNull()
    })

    test('the last step reached starts expanded with its extra, the others folded without it', async () => {
      const { element } = await mount(DownloadAttempt, attempt())

      expect(expandedOf(element)).toEqual(['false', 'true'])
      expect(extrasOf(element)).toEqual([null, 'download log'])
    })

    test('the not-reached row comes last, and does not open', async () => {
      const { element } = await mount(DownloadAttempt, attempt({ slots: { notReached: NOT_REACHED } }))
      const rows = rowsOf(element)

      expect(rows).toHaveLength(3)
      expect(rows[2].textContent).toContain('2 steps not reached yet')
      expect(stepButtonOf(rows[2])).toBeNull()
    })

    test('is silent when it appears in a state other than reading or sending', async () => {
      const { element } = await mount(DownloadAttempt, attempt({ values: { state: 'failed' }, slots: { state: 'Failed' } }))

      expect(liveRegionOf(element).textContent.trim()).toBe('')
    })

    test.each([
      ['the fold row\'s words are empty', { values: { showLabel: '' } }],
      ['progress is given to a finished attempt', { values: { state: 'failed', progressText: '50%' }, slots: { progress: { values: { value: 50, label: 'Attempt 1' } } } }],
      ['progress comes without its words', { slots: { progress: { values: { value: 50, label: 'Attempt 1' } } } }],
      ['the steps are missing', { slots: { steps: [] } }],
      ['the state is not one of an attempt\'s', { values: { state: 'queued' } }]
    ])('is refused when %s', (_, changes) => {
      const args = attempt()
      const error = errorFrom(() => DownloadAttempt.render({
        ...args,
        values: { ...args.values, ...changes.values },
        slots: { ...args.slots, ...changes.slots }
      }))

      expect(error).toBeInstanceOf(ArgumentError)
    })

    test.each(['heading', 'state', 'time', 'summary'])('is refused without its %s', (name) => {
      const args = attempt()
      const { [name]: _, ...slots } = args.slots

      expect(errorFrom(() => DownloadAttempt.render({ ...args, slots }))).toBeInstanceOf(ArgumentError)
    })
  })

  describe('#toggle', () => {
    test('pressing the fold row folds the steps, and pressing it again shows them', async () => {
      const { element } = await mount(DownloadAttempt, attempt())

      foldRowOf(element).click()
      await nextTick()
      expect(foldRowOf(element).getAttribute('aria-expanded')).toBe('false')
      expect(stepsOf(element)).toBeNull()

      foldRowOf(element).click()
      await nextTick()
      expect(foldRowOf(element).getAttribute('aria-expanded')).toBe('true')
      expect(stepsOf(element)).not.toBeNull()
    })

    test('the parent rendering again keeps the user\'s choice', async () => {
      const { element } = await mount(DownloadAttempt, attempt())

      foldRowOf(element).click()
      await nextTick()
      await rerender(element, attempt({ slots: { time: 'Today, 11:41 · 10 s so far' } }))

      expect(foldRowOf(element).getAttribute('aria-expanded')).toBe('false')
    })
  })

  describe('#toggleStep', () => {
    test('pressing a step expands it, and pressing it again folds it', async () => {
      const { element } = await mount(DownloadAttempt, attempt())

      stepButtonOf(rowsOf(element)[0]).click()
      await nextTick()
      expect(expandedOf(element)).toEqual(['true', 'true'])
      expect(extrasOf(element)).toEqual(['read log', 'download log'])

      stepButtonOf(rowsOf(element)[0]).click()
      await nextTick()
      expect(expandedOf(element)).toEqual(['false', 'true'])
    })

    test('pressing the last step reached folds it', async () => {
      const { element } = await mount(DownloadAttempt, attempt())

      stepButtonOf(rowsOf(element)[1]).click()
      await nextTick()

      expect(expandedOf(element)).toEqual(['false', 'false'])
      expect(extrasOf(element)).toEqual([null, null])
    })

    test('folding and showing the steps again starts them over', async () => {
      const { element } = await mount(DownloadAttempt, attempt())

      stepButtonOf(rowsOf(element)[0]).click()
      stepButtonOf(rowsOf(element)[1]).click()
      await nextTick()
      foldRowOf(element).click()
      await nextTick()
      foldRowOf(element).click()
      await nextTick()

      expect(expandedOf(element)).toEqual(['false', 'true'])
    })
  })

  describe('#connect', () => {
    test('an attempt that appears reading announces that it started', async () => {
      const { element } = await mount(DownloadAttempt, attempt())
      await nextTick()

      expect(liveRegionOf(element).textContent.trim()).toBe('Attempt 1: Downloading')
    })
  })

  describe('#stateValueChanged', () => {
    test.each([
      ['paused', 'Paused'],
      ['failed', 'Failed'],
      ['sending', 'Sending'],
      ['onYourRemarkable', 'On your reMarkable']
    ])('announces once the attempt is %s', async (state, words) => {
      const { element } = await mount(DownloadAttempt, attempt({ values: { state: 'interrupted' }, slots: { state: 'Interrupted' } }))

      await rerender(element, attempt({ values: { state }, slots: { state: words } }))

      expect(liveRegionOf(element).textContent.trim()).toBe(`Attempt 1: ${words}`)
    })

    test('announces a paused attempt that starts reading again', async () => {
      const { element } = await mount(DownloadAttempt, attempt({ values: { state: 'paused' }, slots: { state: 'Paused' } }))

      await rerender(element, attempt())
      await nextTick()

      expect(liveRegionOf(element).textContent.trim()).toBe('Attempt 1: Downloading')
    })

    test.each([
      ['interrupted', 'Interrupted'],
      ['cancelled', 'Cancelled']
    ])('says nothing once the attempt is %s', async (state, words) => {
      const { element } = await mount(DownloadAttempt, attempt())

      await rerender(element, attempt({ values: { state }, slots: { state: words } }))

      expect(liveRegionOf(element).textContent.trim()).toBe('')
    })
  })
})
