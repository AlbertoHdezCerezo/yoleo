/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { BatchStatusController } from '../../../src/components/common/batch_status_controller.js'
import StateLabel from '../../../src/components/common/state_label.js'
import { BaseComponent, html, StimulusValueTypes } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import { restorePopoverMethods, stubPopoverMethods } from '../../support/popover.js'
import * as Components from '../../../src/components/index.js'

const LAYER = ['tw:absolute', 'tw:inset-x-0', 'tw:bottom-5', 'tw:z-10', 'tw:flex', 'tw:justify-center', 'tw:pointer-events-none']
const RUNNING = { completed: 2, total: 3, title: 'Sending again 2 of 3…', percentText: '66%' }
const DONE = { succeeded: 2, failed: 1, total: 3, title: 'Sent again: 2 of 3', closeLabel: 'Close' }
const OUTCOMES = [
  StateLabel.forOutcome('succeeded').descriptionWith({ word: '2 queued', facts: 'Slides from the talk, Reading list for the seminar' }),
  StateLabel.forOutcome('failed').descriptionWith({ word: '1 couldn’t', facts: 'Quarterly letter, Q3: the website refused access (403)' })
]
const running = (values = {}) => ({ id: 'batch', values: { ...RUNNING, ...values } })
const done = (values = {}) => ({ id: 'batch', done: true, values: { ...DONE, ...values }, slots: { outcomes: OUTCOMES } })
const without = (values, name) => Object.fromEntries(Object.entries(values).filter(([key]) => key !== name))

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

const boxOf = element => element.querySelector('#batch-box')
const statusOf = element => element.querySelector('[role="status"]')
const barOf = element => element.querySelector('[data-controller="yo-common--progress-bar"]')
const segmentsOf = element => [...element.querySelectorAll('[data-controller="yo-common--progress-bar-segment"]')]
const closeOf = element => element.querySelector('[data-controller="yo-common--icon-button"]')
const linesOf = element => [...element.querySelectorAll('[data-controller="yo-common--list-item-description"]')]

// A list's view, as the downloads list will have: it shows the batch running, then its result until Close.
const calls = []
class Downloads extends BaseComponent {
  static {
    this.identifier = 'yo-test--downloads'
    this.value('finished', StimulusValueTypes.Boolean, { default: true })
  }

  static template () {
    const status = this.finished ? done() : running()
    return html`${BatchStatusController.render({ ...status, actions: { dismiss: this.boundMethodToChildComponent('closeBatchStatus') } })}`
  }

  closeBatchStatus (event) {
    calls.push(event.type)
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountDownloads = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Downloads.identifier, Downloads)
  render(Downloads.render(), container)
  await application.start()
  return {
    view: application.getControllerForElementAndIdentifier(container.firstElementChild, Downloads.identifier),
    element: document.getElementById('batch')
  }
}

// Close's tooltip opens a popover when the button gets focus
beforeEach(stubPopoverMethods)
afterEach(restorePopoverMethods)
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  calls.length = 0
})

describe('BatchStatus', () => {
  beforeAll(() => register(new Application(), Components))

  describe('constructor', () => {
    test.each(['completed', 'total'])('running without %s raises an ArgumentError', (name) => {
      const error = errorFrom(() => BatchStatusController.render({ values: without(RUNNING, name) }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--batch-status')
    })

    test.each(['succeeded', 'failed', 'total', 'closeLabel'])('done without %s raises an ArgumentError', (name) => {
      const error = errorFrom(() => BatchStatusController.render({ done: true, values: without(DONE, name) }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--batch-status')
    })

    test('done without an outcome line raises an ArgumentError', () => {
      const error = errorFrom(() => BatchStatusController.render({ done: true, values: DONE }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--batch-status')
    })

    test('done with a blank closeLabel raises an ArgumentError', () => {
      const error = errorFrom(() => BatchStatusController.render(done({ closeLabel: ' ' })))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--batch-status')
    })

    test.each([['running', running], ['done', done]])('%s without a title raises an ArgumentError', (_, args) => {
      const error = errorFrom(() => BatchStatusController.render(args({ title: ' ' })))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--batch-status')
    })

    test('running needs none of the result\'s values, and done none of the progress\'s', () => {
      expect(() => BatchStatusController.render({ values: RUNNING })).not.toThrow()
      expect(() => BatchStatusController.render({ done: true, values: DONE, slots: { outcomes: OUTCOMES } })).not.toThrow()
    })
  })

  describe('.render', () => {
    test('is a layer at the bottom of the list area holding a box the view can focus, named by the title', async () => {
      const { element } = await mount(BatchStatusController, running())

      expect(element.localName).toBe('div')
      expect([...element.classList]).toEqual(expect.arrayContaining(LAYER))
      expect(element.children).toHaveLength(1)
      expect(boxOf(element)).toBe(element.firstElementChild)
      expect(boxOf(element).getAttribute('tabindex')).toBe('-1')
      expect(boxOf(element).classList).toContain('tw:pointer-events-auto')
      expect(boxOf(element).getAttribute('aria-labelledby')).toBe(statusOf(element).id)
    })

    test.each([['running', running, 'Sending again 2 of 3…'], ['done', done, 'Sent again: 2 of 3']])(
      '%s says the title, and only the title, in a status region first in the box', async (_, args, title) => {
        const { element } = await mount(BatchStatusController, args())

        expect(boxOf(element).firstElementChild).toBe(statusOf(element))
        expect(element.querySelectorAll('[role="status"]')).toHaveLength(1)
        expect(statusOf(element).textContent).toBe(title)
      })

    test('running renders a Spinner, the title, the percentage hidden from screen readers and a progressbar at completed of total', async () => {
      const { element } = await mount(BatchStatusController, running())
      const percent = [...boxOf(element).querySelectorAll('[aria-hidden="true"]')].find(text => text.textContent === '66%')

      expect(element.dataset.done).toBe('false')
      expect(boxOf(element).querySelector('[data-controller="yo-common--spinner"]')).not.toBeNull()
      expect(boxOf(element).textContent).toContain('Sending again 2 of 3…')
      expect(percent).toBeDefined()
      expect(barOf(element).getAttribute('role')).toBe('progressbar')
      expect(barOf(element).getAttribute('aria-hidden')).toBeNull()
      expect(barOf(element).getAttribute('aria-label')).toBe('Sending again 2 of 3…')
      expect(barOf(element).getAttribute('aria-valuenow')).toBe('2')
      expect(barOf(element).getAttribute('aria-valuemax')).toBe('3')
      expect(barOf(element).getAttribute('aria-valuetext')).toBe('66%')
      expect(closeOf(element)).toBeNull()
    })

    test('running without percentText shows no percentage, and the bar says its own value', async () => {
      const { element } = await mount(BatchStatusController, running({ percentText: undefined }))

      expect(boxOf(element).textContent).not.toContain('%')
      expect(barOf(element).getAttribute('aria-valuetext')).toBeNull()
    })

    test('done renders the title, a Close IconButton named by closeLabel, the two segments in proportion and one ListItemDescription per outcome', async () => {
      const { element } = await mount(BatchStatusController, done())
      const [succeeded, failed] = segmentsOf(element)

      expect(element.dataset.done).toBe('true')
      expect(boxOf(element).querySelector('[data-controller="yo-common--spinner"]')).toBeNull()
      expect(boxOf(element).textContent).toContain('Sent again: 2 of 3')
      expect(closeOf(element).getAttribute('data-yo-common--icon-button-label-value')).toBe('Close')
      expect(barOf(element).getAttribute('aria-hidden')).toBe('true')
      expect(segmentsOf(element)).toHaveLength(2)
      expect(succeeded.dataset.variant).toBe('success')
      expect(parseFloat(succeeded.style.width)).toBeCloseTo(200 / 3)
      expect(failed.dataset.variant).toBe('danger')
      expect(parseFloat(failed.style.width)).toBeCloseTo(100 / 3)
      expect(linesOf(element).map(line => line.textContent.replace(/\s+/g, ' ').trim())).toEqual([
        '2 queued · Slides from the talk, Reading list for the seminar',
        '1 couldn’t · Quarterly letter, Q3: the website refused access (403)'
      ])
      expect(linesOf(element).map(line => line.dataset.tone)).toEqual(['success', 'danger'])
      expect(linesOf(element).map(line => line.dataset.wrap)).toEqual(['true', 'true'])
    })

    test('done with every item succeeded draws the success segment alone, across the bar', async () => {
      const { element } = await mount(BatchStatusController, done({ succeeded: 3, failed: 0, title: 'Sent again: 3 of 3' }))

      expect(segmentsOf(element).map(segment => segment.dataset.variant)).toEqual(['success'])
      expect(parseFloat(segmentsOf(element)[0].style.width)).toBeCloseTo(100)
    })
  })

  describe('in a view', () => {
    test('the batch ending keeps the status region and changes its title, so the result is announced', async () => {
      const { view, element } = await mountDownloads()
      view.finishedValue = false
      await nextTick()
      const status = statusOf(element)

      view.finishedValue = true
      await nextTick()

      expect(statusOf(element)).toBe(status)
      expect(status.textContent).toBe('Sent again: 2 of 3')
    })
  })

  describe('#requestDismiss', () => {
    test('Close dispatches dismiss, which runs the caller\'s method', async () => {
      const { element } = await mountDownloads()

      closeOf(element).click()
      await nextTick()

      expect(calls).toEqual(['yo-common--batch-status:dismiss'])
    })
  })
})
