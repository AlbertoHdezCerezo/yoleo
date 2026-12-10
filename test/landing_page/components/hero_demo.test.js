/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import * as NewDownload from '../../../src/app/components/new_download/index.js'
import { PreviewManager } from '../../../src/app/managers/downloads/preview_manager.js'
import * as Ui from '../../../src/lib/ui_framework/components/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import * as Webpage from '../../../landing_page/components/index.js'
import { HeroDemoComponent } from '../../../landing_page/components/hero_demo_component.js'
import { restorePopoverMethods, stubPopoverMethods } from '../../support/popover.js'
import { FakeResizeObserver } from '../../support/resize_observer.js'

// What Downloads.Preview gives the card once it has read the demo's document.
const PREVIEW = {
  url: 'https://arxiv.org/pdf/Attention%20Is%20All%20You%20Need.pdf',
  site: 'arxiv.org',
  format: 'pdf',
  title: null,
  fileName: null,
  author: null,
  size: 2_215_244,
  pages: null,
  name: 'Attention Is All You Need',
  folderPath: '/YoLeo/Papers',
  checks: []
}

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

/** @type {{ application: Application, container: HTMLElement }[]} what each mount() started, stopped after each test */
const mounted = []

// The test's own mount: the demo runs the extension's NewDownload components beside the landing page's.
const mount = async (args = {}) => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  mounted.push({ application, container })
  register(application, { Ui, NewDownload, Webpage })
  render(HeroDemoComponent.render({ id: 'demo', ...args }), container)
  await application.start()
  const element = container.firstElementChild
  return { element, component: application.getControllerForElementAndIdentifier(element, HeroDemoComponent.identifier) }
}

// the card's folder picker measures its rows, and its buttons' tooltips are popovers, which jsdom has neither of
beforeEach(() => {
  window.ResizeObserver = FakeResizeObserver
  stubPopoverMethods()
})

// Each demo leaves its container first, so it disconnects and gives Downloads.Preview its own call back.
afterEach(async () => {
  jest.useRealTimers()
  restorePopoverMethods()
  mounted.forEach(({ container }) => container.replaceChildren())
  await nextTick()
  mounted.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
})

const railOf = element => [...element.querySelectorAll('ol > li > button')]
// what a screen reader hears: the count's words, not its digit, then the step's name
const nameOf = (button) => {
  const heard = button.cloneNode(true)
  heard.querySelectorAll('[aria-hidden="true"]').forEach(hidden => hidden.remove())
  return heard.textContent.replace(/\s+/g, ' ').trim()
}
const currentStepOf = element => railOf(element).findIndex(button => button.getAttribute('aria-current') === 'step')
const calloutOf = element => element.querySelector('#demo-callout')
const cardOf = element => element.querySelector('#demo-card')
const phaseOf = element => cardOf(element).querySelector('form').dataset.phase

/** With fake timers: lets the script's time pass, and Stimulus render what changed. */
const advance = time => jest.advanceTimersByTimeAsync(time)

describe('HeroDemo', () => {
  describe('.render', () => {
    test('renders a rail of the five steps, the first one current, and its callout', async () => {
      const { element } = await mount()

      expect(railOf(element).map(nameOf)).toEqual([
        'Step 1: Find a link', 'Step 2: Click the mark', 'Step 3: Check the folder', 'Step 4: Download', 'Step 5: On your reMarkable'
      ])
      expect(currentStepOf(element)).toBe(0)
      expect(calloutOf(element).dataset.component).toBe('webpage--callout')
      expect(calloutOf(element).querySelector('p').textContent.trim()).toBe('Step 1 of 5')
    })

    test('shows the page with the mark at rest and no card on the first step', async () => {
      const { element } = await mount()

      expect(element.querySelector('#demo-mark').dataset.component).toBe('new-download--link-mark')
      expect(element.querySelector('#demo-mark').dataset.pointed).toBe('false')
      expect(cardOf(element)).toBeNull()
    })

    test('shows the extension\'s card, ready, with what Downloads.Preview gave', async () => {
      const { element } = await mount({ values: { step: 2, preview: PREVIEW } })

      expect(cardOf(element).dataset.component).toBe('new-download--widget-card')
      expect(phaseOf(element)).toBe('ready')
      expect(cardOf(element).textContent).toContain('Attention Is All You Need')
      expect(cardOf(element).textContent).toContain('2.2 MB')
    })

    test('shows the card reading until Downloads.Preview answers', async () => {
      const { element } = await mount({ values: { step: 1 } })

      expect(cardOf(element).querySelector('[data-component="new-download--document-preview"]').dataset.reading).toBe('true')
    })

    test('shows the download started, the reMarkable and a link to the stores on the last step', async () => {
      const { element } = await mount({ values: { step: 4, preview: PREVIEW } })

      expect(phaseOf(element)).toBe('started')
      expect(element.textContent).toContain('On your reMarkable')
      expect(calloutOf(element).querySelector('a').getAttribute('href')).toBe('#install')
    })

    test('refuses a step past the last', () => {
      expect(() => HeroDemoComponent.render({ values: { step: 5 } })).toThrow(ArgumentError)
    })
  })

  describe('#connect', () => {
    test('answers Downloads.Preview from the script while the demo is on the page, and gives it back after', async () => {
      const ownCall = PreviewManager.call
      const { element } = await mount()

      expect(PreviewManager.call).not.toBe(ownCall)

      element.remove()
      await nextTick()
      expect(PreviewManager.call).toBe(ownCall)
    })
  })

  describe('#openCard', () => {
    test('opens the card on the mark, and fills it with the scripted preview', async () => {
      jest.useFakeTimers()
      const { element } = await mount()

      element.querySelector('#demo-mark button').click()
      await advance(0)
      expect(currentStepOf(element)).toBe(1)

      await advance(1000)
      expect(phaseOf(element)).toBe('ready')
      expect(cardOf(element).textContent).toContain('Attention Is All You Need')
      expect(cardOf(element).textContent).toContain('/YoLeo/Papers')
    })
  })

  describe('#next', () => {
    test('moves on to the next step', async () => {
      const { element } = await mount({ values: { step: 2, preview: PREVIEW } })

      calloutOf(element).querySelector('button').click()
      await nextTick()

      expect(currentStepOf(element)).toBe(3)
    })

    test('on the Download step, presses Download: the download starts, then it is on the reMarkable', async () => {
      jest.useFakeTimers()
      const { element } = await mount({ values: { step: 3, preview: PREVIEW } })

      calloutOf(element).querySelector('button').click()
      await advance(0)
      expect(phaseOf(element)).toBe('starting')

      await advance(1500)
      expect(currentStepOf(element)).toBe(4)
      expect(phaseOf(element)).toBe('started')
    })
  })

  describe('#startDownload', () => {
    test('starts from the card\'s own Download button', async () => {
      jest.useFakeTimers()
      const { element } = await mount({ values: { step: 3, preview: PREVIEW } })

      cardOf(element).querySelector('button[type=submit]').click()
      await advance(0)
      expect(phaseOf(element)).toBe('starting')

      await advance(1500)
      expect(currentStepOf(element)).toBe(4)
    })
  })

  describe('#goTo', () => {
    test('goes to the step pressed on the rail', async () => {
      const { element } = await mount({ values: { preview: PREVIEW } })

      railOf(element)[2].click()
      await nextTick()

      expect(currentStepOf(element)).toBe(2)
      expect(phaseOf(element)).toBe('ready')
    })
  })

  describe('#pointAtLink', () => {
    test('wakes the mark while the pointer is on the marked link', async () => {
      const { element } = await mount()
      const mark = element.querySelector('#demo-mark')

      mark.parentElement.dispatchEvent(new Event('pointerenter'))
      await nextTick()

      expect(element.querySelector('#demo-mark').dataset.pointed).toBe('true')
    })
  })

  describe('#leaveLink', () => {
    test('lets the mark rest again once the pointer leaves the marked link', async () => {
      const { element } = await mount()
      const link = element.querySelector('#demo-mark').parentElement

      link.dispatchEvent(new Event('pointerenter'))
      await nextTick()
      link.dispatchEvent(new Event('pointerleave'))
      await nextTick()

      expect(element.querySelector('#demo-mark').dataset.pointed).toBe('false')
    })
  })

  describe('#closeCard', () => {
    test('closes the card and goes back to the first step', async () => {
      const { element } = await mount({ values: { step: 2, preview: PREVIEW } })

      element.querySelector('#demo-card-close').click()
      await nextTick()

      expect(currentStepOf(element)).toBe(0)
      expect(cardOf(element)).toBeNull()
    })
  })
  describe('#stepValueChanged', () => {
    test('gives the focus back to the mark when the card\'s Close took it away', async () => {
      const { element } = await mount({ values: { step: 2, preview: PREVIEW } })

      const close = element.querySelector('#demo-card-close')
      close.focus()
      close.click()
      await nextTick()

      expect(document.activeElement).toBe(element.querySelector('#demo-mark-button'))
    })

    test('moves the focus to the callout\'s link when its button became one, on the last step', async () => {
      jest.useFakeTimers()
      const { element } = await mount({ values: { step: 3, preview: PREVIEW } })

      const press = calloutOf(element).querySelector('button')
      press.focus()
      press.click()
      await advance(1500)

      expect(document.activeElement).toBe(calloutOf(element).querySelector('a'))
    })

    test('leaves the focus where it is when it stayed, on the rail', async () => {
      const { element } = await mount({ values: { preview: PREVIEW } })

      railOf(element)[2].focus()
      railOf(element)[2].click()
      await nextTick()

      expect(document.activeElement).toBe(railOf(element)[2])
    })
  })
})
