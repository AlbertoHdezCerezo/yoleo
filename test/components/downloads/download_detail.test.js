/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { Attempt } from '../../../src/app/models/attempt.js'
import { Download } from '../../../src/app/models/download.js'
import DownloadDetail from '../../../src/components/downloads/download_detail_controller.js'
import * as Components from '../../../src/components/index.js'
import { BaseComponent } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import { FakeResizeObserver } from '../../support/resize_observer.js'

const attempt = (number, state = 'failed') => ({
  id: `attempt-${number}`,
  values: { state, showLabel: 'Show steps', hideLabel: 'Hide steps' },
  slots: {
    heading: `Attempt ${number}`,
    state: 'Failed',
    time: 'Today, 10:31 · 4 s',
    summary: 'Stopped at step 1 of 4',
    steps: [{ slots: { default: 'Read the page', descriptions: [{ tone: 'danger', slots: { state: 'Failed', default: '10:31:04 · 4 s' } }] } }]
  }
})

/** Attempts numbered from `count` down to 1: newest first. */
const attempts = count => Array.from({ length: count }, (_, index) => attempt(count - index))

const EMPTY = { slots: { visual: { values: { name: 'clock' } }, heading: 'No attempts yet', description: '2 downloads are ahead of it.' } }

const icon = name => ({ values: { name } })
const BUTTONS = [
  { variant: 'primary', slots: { default: 'Try again', leadingVisual: icon('retry') } },
  { tag: 'a', attributes: { href: 'https://letters.example.org/2026/q3/quarterly-letter.pdf', target: '_blank' }, slots: { default: 'Open the link', leadingVisual: icon('external') } },
  { variant: 'invisible', slots: { default: 'Remove', leadingVisual: icon('trash') } }
]

const detail = ({ surface = 'manager', values = {}, slots = {} } = {}) => ({
  id: 'download-1',
  ...(surface && { surface }),
  values: { state: 'failed', format: 'PDF', navLabel: 'Download', attemptsLabel: 'Attempts', ...values },
  slots: {
    title: 'Quarterly letter, Q3',
    state: 'Failed',
    stateFacts: '2 attempts',
    link: 'letters.example.org/2026/q3/quarterly-letter.pdf',
    details: { slots: { items: [{ slots: { term: 'Folder', default: '/YoLeo' } }] } },
    attempts: attempts(2),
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

const allCardsOf = element => [...element.querySelectorAll('[role="tabpanel"] article')]
const cardsOf = element => allCardsOf(element).filter(card => !card.hidden)
const headingsOf = element => cardsOf(element).map(card => card.querySelector('h3').textContent.trim())
const openOf = element => cardsOf(element).map(card => card.querySelector('header + button').getAttribute('aria-expanded'))
const tabOf = element => element.querySelector('[role="tab"]')
const stateLineOf = element => element.querySelector('h2 + [data-component="common--list-item-description"]')
const showOlderOf = element => [...element.querySelectorAll('[role="tabpanel"] button')].find(button => !button.closest('article'))
const thumbnailOf = element => element.querySelector('[data-component="common--document-thumbnail"]')
// the pane's own buttons, not the cards' nor the tabs'
const buttonsOf = element => [...element.querySelectorAll(':scope > div > [data-component="common--button"]')]

// The Downloads view with an open download, as its ticket has it: it hears Try again.
const heard = []
class Downloads extends BaseComponent {
  static {
    this.identifier = 'yo-test--downloads'
  }

  static template () {
    return DownloadDetail.render(detail({
      slots: { buttons: [{ slots: { default: 'Try again', leadingVisual: icon('retry') }, actions: { press: this.boundMethodToChildComponent('restart') } }] }
    }))
  }

  restart () {
    heard.push('restart')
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
  return container.querySelector('[data-controller="yo-downloads--download-detail"]')
}

beforeAll(() => {
  window.ResizeObserver = FakeResizeObserver
})

afterEach(() => {
  heard.length = 0
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
})

describe('DownloadDetail', () => {
  describe('.render', () => {
    test('renders the document\'s heading: the thumbnail, the title as h2, the state line and the link', async () => {
      const { element } = await mount(DownloadDetail, detail())

      expect(thumbnailOf(element).getAttribute('data-yo-common--document-thumbnail-format-value')).toBe('PDF')
      expect(element.querySelector('h2').textContent.trim()).toBe('Quarterly letter, Q3')
      expect(stateLineOf(element).textContent.trim()).toBe('Failed · 2 attempts')
      expect(stateLineOf(element).nextElementSibling.textContent.trim()).toBe('letters.example.org/2026/q3/quarterly-letter.pdf')
    })

    test('gives the title its id and lets a view focus it', async () => {
      const { element } = await mount(DownloadDetail, detail())
      const title = element.querySelector('h2')

      expect(title.id).toBe(`${element.id}-title`)
      expect(title.getAttribute('tabindex')).toBe('-1')
    })

    test('cuts the title after two lines', async () => {
      const { element } = await mount(DownloadDetail, detail())

      expect(element.querySelector('h2').classList).toContain('tw:line-clamp-2')
    })

    test('without its facts, the state\'s word stands alone', async () => {
      const { element } = await mount(DownloadDetail, detail({ values: { state: 'onYourRemarkable' }, slots: { state: 'On your reMarkable', stateFacts: null } }))

      expect(stateLineOf(element).textContent.trim()).toBe('On your reMarkable')
    })

    test.each([
      [null, 'popup', 'medium', 'xsmall'],
      ['sidePanel', 'sidePanel', 'medium', 'xsmall'],
      ['manager', 'manager', 'large', 'small']
    ])('on the %s surface, writes data-surface="%s" and draws a %s thumbnail and an %s title', async (surface, written, thumbnail, title) => {
      const { element } = await mount(DownloadDetail, detail({ surface }))

      expect(element.dataset.surface).toBe(written)
      expect(thumbnailOf(element).dataset.size).toBe(thumbnail)
      expect(element.querySelector('h2').dataset.size).toBe(title)
    })

    test('renders the buttons small, in the caller\'s order and variants, between the heading and the details', async () => {
      const { element } = await mount(DownloadDetail, detail({ slots: { buttons: BUTTONS } }))
      const row = buttonsOf(element)[0].parentElement

      expect(buttonsOf(element).map(button => button.textContent.trim())).toEqual(['Try again', 'Open the link', 'Remove'])
      expect(buttonsOf(element).map(button => button.dataset.size)).toEqual(['small', 'small', 'small'])
      expect(buttonsOf(element).map(button => button.dataset.variant)).toEqual(['primary', 'default', 'invisible'])
      expect(buttonsOf(element)[1].localName).toBe('a')
      expect(row.previousElementSibling.contains(element.querySelector('h2'))).toBe(true)
      expect(row.nextElementSibling.localName).toBe('dl')
    })

    test('a press runs the caller\'s method', async () => {
      const element = await mountDownloads()

      buttonsOf(element)[0].click()

      expect(heard).toEqual(['restart'])
    })

    test('without buttons, draws no row for them', async () => {
      const { element } = await mount(DownloadDetail, detail())

      expect([...element.children].map(child => child.localName)).toEqual(['div', 'dl', 'div'])
    })

    test.each([
      ['queued', 'muted', 'clock'],
      ['reading', 'ink', 'download-tray'],
      ['sending', 'ink', 'upload'],
      ['paused', 'muted', 'pause'],
      ['interrupted', 'attention', 'pulse'],
      ['cancelled', 'muted', 'square'],
      ['failed', 'danger', 'no-access'],
      ['onYourRemarkable', 'success', 'check']
    ])('a %s download has a %s state line led by the %s icon, as StateLabel says, which wraps', async (state, tone, icon) => {
      const { element } = await mount(DownloadDetail, detail({ values: { state } }))

      expect(stateLineOf(element).dataset.wrap).toBe('true')
      expect(stateLineOf(element).dataset.tone).toBe(tone)
      expect(stateLineOf(element).querySelector('svg').getAttribute('data-yo-common--icon-name-value')).toBe(icon)
    })

    test('renders the details as a small DescriptionList', async () => {
      const { element } = await mount(DownloadDetail, detail())
      const list = element.querySelector('dl')

      expect(list.dataset.size).toBe('small')
      expect(list.querySelector('dt').textContent).toBe('Folder')
    })

    test('renders one tab, named by its words and counting the attempts, in a tab list with its name', async () => {
      const { element } = await mount(DownloadDetail, detail({ slots: { attempts: attempts(3) } }))

      expect(element.querySelectorAll('[role="tab"]')).toHaveLength(1)
      expect(element.querySelector('[role="tablist"]').getAttribute('aria-label')).toBe('Download')
      expect(tabOf(element).textContent.replace(/\s+/g, ' ').trim()).toBe('Attempts 3')
      expect(tabOf(element).getAttribute('aria-selected')).toBe('true')
    })

    test('renders a card per attempt, newest first, with h3 headings and only the newest open', async () => {
      const { element } = await mount(DownloadDetail, detail({ slots: { attempts: attempts(3) } }))

      expect(headingsOf(element)).toEqual(['Attempt 3', 'Attempt 2', 'Attempt 1'])
      expect(openOf(element)).toEqual(['true', 'false', 'false'])
    })

    test('opens the newest attempt whatever the caller passed', async () => {
      const [newest, older] = attempts(2)
      const closed = { ...newest, values: { ...newest.values, open: false } }
      const opened = { ...older, values: { ...older.values, open: true } }
      const { element } = await mount(DownloadDetail, detail({ slots: { attempts: [closed, opened] } }))

      expect(openOf(element)).toEqual(['true', 'false'])
    })

    test('shows four attempts with no button', async () => {
      const { element } = await mount(DownloadDetail, detail({ slots: { attempts: attempts(4) } }))

      expect(cardsOf(element)).toHaveLength(4)
      expect(showOlderOf(element)).toBeUndefined()
    })

    test('past four attempts, shows the newest four and the button, and counts them all', async () => {
      const { element } = await mount(DownloadDetail, detail({
        values: { showOlderLabel: 'Show 2 older attempts' },
        slots: { attempts: attempts(6) }
      }))

      expect(headingsOf(element)).toEqual(['Attempt 6', 'Attempt 5', 'Attempt 4', 'Attempt 3'])
      expect(showOlderOf(element).textContent.trim()).toBe('Show 2 older attempts')
      expect(tabOf(element).textContent).toContain('6')
    })

    test('with no attempts, counts 0 and shows the blank slate, bordered, with an h3', async () => {
      const { element } = await mount(DownloadDetail, detail({ values: { state: 'queued' }, slots: { attempts: [], empty: EMPTY } }))
      const blankslate = element.querySelector('[role="tabpanel"] [data-component="common--blankslate"]')

      expect(tabOf(element).textContent).toContain('0')
      expect(cardsOf(element)).toHaveLength(0)
      expect(blankslate.dataset.border).toBe('true')
      expect(blankslate.querySelector('h3').textContent.trim()).toBe('No attempts yet')
    })

    test('keeps each card when a newer attempt pushes it past the fourth, hidden', async () => {
      const { element } = await mount(DownloadDetail, detail({ values: { showOlderLabel: 'Show 1 older attempt' }, slots: { attempts: attempts(4) } }))
      const oldest = cardsOf(element)[3]

      render(DownloadDetail.render(detail({ values: { showOlderLabel: 'Show 1 older attempt' }, slots: { attempts: attempts(5) } })), element.parentElement)
      await nextTick()

      expect(allCardsOf(element)[4]).toBe(oldest)
      expect(oldest.hidden).toBe(true)
    })

    test('keeps each card when the parent renders again with a newer attempt', async () => {
      const { element } = await mount(DownloadDetail, detail())
      const card = cardsOf(element)[0]

      render(DownloadDetail.render(detail({ slots: { attempts: attempts(3) } })), element.parentElement)
      await nextTick()

      expect(cardsOf(element)[1]).toBe(card)
      expect(openOf(element)).toEqual(['true', 'false', 'false'])
    })

    test.each([
      ['the tab list has no name', { values: { navLabel: '' } }],
      ['the tab has no words', { values: { attemptsLabel: ' ' } }],
      ['an attempt has no id', { slots: { attempts: [{ ...attempt(1), id: undefined }] } }],
      ['there are no attempts and no blank slate', { slots: { attempts: [] } }],
      ['there are more than four attempts and no words for the button', { slots: { attempts: attempts(5) } }],
      ['the state is not one of a download\'s', { values: { state: 'sent' } }],
      ['the surface is not one it knows', { surface: 'widget' }]
    ])('is refused when %s', (_, changes) => {
      const args = detail(changes)

      expect(errorFrom(() => DownloadDetail.render(args))).toBeInstanceOf(ArgumentError)
    })

    test.each(['title', 'state', 'link', 'details'])('is refused without its %s', (name) => {
      const args = detail()
      const { [name]: _, ...slots } = args.slots

      expect(errorFrom(() => DownloadDetail.render({ ...args, slots }))).toBeInstanceOf(ArgumentError)
    })
  })

  describe('.optionsFor', () => {
    const ATTEMPT_WORDS = {
      heading: number => `Attempt ${number}`,
      states: { queued: 'Queued', reading: 'Downloading', sending: 'Sending', paused: 'Paused', cancelled: 'Cancelled', interrupted: 'Interrupted', failed: 'Failed', onYourRemarkable: 'On your reMarkable' },
      showSteps: 'Show steps',
      hideSteps: 'Hide steps',
      time: ({ startedAt }) => `from ${startedAt}`,
      progress: ({ percent }) => `${percent}%`,
      summary: ({ done }) => `${done} done`,
      stages: { fetch: 'Get', parse: 'Check', send: 'Send' },
      stepStates: { done: 'Done', paused: 'Paused', interrupted: 'Interrupted', cancelled: 'Cancelled', failed: 'Failed' },
      stepFacts: ({ stage }) => stage,
      notReachedTitle: stages => stages.join(', '),
      notReachedFacts: ({ count }) => `${count} left`,
      lineTime: at => at,
      details: {
        configuration: { term: 'Configuration', value: ({ kind }) => kind },
        folder: { term: 'Folder' },
        stop: { paused: 'Paused at', cancelled: 'Cancelled at', stopped: 'Stopped at', value: ({ stage }) => stage },
        savedAs: { term: 'Saved as', value: ({ folderPath }) => folderPath }
      }
    }

    /** Words that name what they were given, so a spec can see the facts each slot got. */
    const WORDS = {
      nav: 'Download',
      attempts: 'Attempts',
      showOlder: count => `Show ${count} older`,
      stateFacts: ({ state, attempts, folderPath }) => `${state}, ${attempts} started, in ${folderPath}`,
      details: {
        name: 'Name',
        folder: 'Folder',
        format: { term: 'Format', value: format => format.toUpperCase() },
        configuration: { term: 'Configuration', value: ({ kind }) => `configuration ${kind}` },
        requested: { term: 'Asked for', value: at => `asked at ${at}` }
      },
      empty: { heading: 'No attempts yet', description: 'It is waiting for its turn.' },
      attempt: ATTEMPT_WORDS
    }

    const download = (values = {}) => new Download({
      id: 'download-fixture',
      link: 'https://letters.example.org/quarterly-letter.pdf',
      name: 'Quarterly letter',
      requestedAt: 't0',
      state: 'failed',
      ...values
    })

    const failed = (number, values = {}) => new Attempt({
      id: `attempt-${number}`,
      downloadId: 'download-fixture',
      number,
      state: 'failed',
      folderPath: '/YoLeo',
      documentName: 'Quarterly letter',
      configuration: { kind: 'default', folderPath: '/YoLeo', sizeLimit: null, acceptedFormats: null },
      failure: { stage: 'fetch', reason: 'SITE_UNREACHABLE', retryable: true },
      startedAt: `t${number}`,
      finishedAt: `t${number}`,
      steps: [{ stage: 'fetch', state: 'failed', startedAt: `t${number}`, endedAt: `t${number}`, detail: 'SITE_UNREACHABLE', percent: null }],
      ...values
    })
    const queued = number => failed(number, { state: 'queued', failure: null, finishedAt: null, steps: [] })

    const mountOf = async (model, attempts, options = {}) => mount(DownloadDetail, DownloadDetail.optionsFor(model, attempts, { id: 'pane', words: WORDS, ...options }))
    const detailsOf = element => [...element.querySelectorAll(':scope > dl > div')].map(item => [item.querySelector('dt').textContent.trim(), item.querySelector('dd').textContent.trim()])

    test('heads the pane with the download\'s name, state and link', async () => {
      const { element } = await mountOf(download(), [failed(1), failed(2)])

      expect(element.querySelector('h2').textContent.trim()).toBe('Quarterly letter')
      expect(stateLineOf(element).textContent).toContain('Failed')
      expect(stateLineOf(element).textContent).toContain('failed, 2 started, in /YoLeo')
      expect(element.textContent).toContain('https://letters.example.org/quarterly-letter.pdf')
    })

    test('draws the surface it is given, the popup by default', async () => {
      const { element: popup } = await mountOf(download(), [failed(1)])
      const { element: manager } = await mountOf(download(), [failed(1)], { surface: 'manager' })

      expect(popup.dataset.surface).toBe('popup')
      expect(manager.dataset.surface).toBe('manager')
    })

    test('draws the caller\'s buttons, and no row without them', async () => {
      const { element: withButtons } = await mountOf(download(), [failed(1)], { buttons: BUTTONS })
      const { element: without } = await mountOf(download(), [failed(1)])

      expect(buttonsOf(withButtons).map(button => button.textContent.trim())).toEqual(['Try again', 'Open the link', 'Remove'])
      expect(buttonsOf(without)).toEqual([])
    })

    test('with no facts in its words, the state\'s word stands alone', async () => {
      const { element } = await mountOf(download({ state: 'onYourRemarkable' }), [failed(1, { state: 'onYourRemarkable', failure: null })], {
        words: { ...WORDS, stateFacts: () => null }
      })

      expect(stateLineOf(element).textContent.trim()).toBe('On your reMarkable')
    })

    test('has a card per attempt, newest first, keyed by the pane\'s id and its number, with only the newest open', async () => {
      const { element } = await mountOf(download(), [failed(1), failed(2)])

      expect(headingsOf(element)).toEqual(['Attempt 2', 'Attempt 1'])
      expect(cardsOf(element).map(card => card.id)).toEqual(['pane-attempt-2', 'pane-attempt-1'])
      expect(openOf(element)).toEqual(['true', 'false'])
    })

    test('leaves out an attempt still queued, which has not started', async () => {
      const { element } = await mountOf(download({ state: 'queued' }), [failed(1), queued(2)])

      expect(headingsOf(element)).toEqual(['Attempt 1'])
      expect(tabOf(element).textContent.replace(/\s+/g, ' ').trim()).toBe('Attempts 1')
    })

    test('with no attempt started, the blank slate says so and the tab counts none', async () => {
      const { element } = await mountOf(download({ state: 'queued' }), [queued(1)])

      expect(cardsOf(element)).toEqual([])
      expect(element.querySelector('[role="tabpanel"] h3').textContent.trim()).toBe('No attempts yet')
      expect(tabOf(element).textContent.replace(/\s+/g, ' ').trim()).toBe('Attempts 0')
      expect(stateLineOf(element).textContent).toContain('queued, 0 started, in /YoLeo')
    })

    test('its details are its name, the latest attempt\'s folder, format and configuration, and when it was asked for', async () => {
      const { element } = await mountOf(download(), [failed(1), failed(2, { folderPath: '/YoLeo/Letters', format: 'pdf' })])

      expect(detailsOf(element)).toEqual([
        ['Name', 'Quarterly letter'],
        ['Folder', '/YoLeo/Letters'],
        ['Format', 'PDF'],
        ['Configuration', 'configuration default'],
        ['Asked for', 'asked at t0']
      ])
      expect(element.querySelector('[data-component="common--document-thumbnail"]').textContent.trim()).toBe('PDF')
    })

    test('a retry that has not read the document yet keeps the format an attempt before it found', async () => {
      const { element } = await mountOf(download({ state: 'queued' }), [failed(1, { format: 'epub' }), queued(2)])

      expect(detailsOf(element)).toContainEqual(['Format', 'EPUB'])
    })

    test('before an attempt reads the document, its details have no format and the thumbnail is a plain sheet', async () => {
      const { element } = await mountOf(download(), [failed(1)])

      expect(detailsOf(element).map(([term]) => term)).not.toContain('Format')
      expect(element.querySelector('[data-component="common--document-thumbnail"]').textContent.trim()).toBe('')
    })

    test('past four attempts, the older ones wait behind a button that counts them', async () => {
      const attempts = [1, 2, 3, 4, 5, 6].map(number => failed(number))
      const { element } = await mountOf(download(), attempts)

      expect(headingsOf(element)).toEqual(['Attempt 6', 'Attempt 5', 'Attempt 4', 'Attempt 3'])
      expect(showOlderOf(element).textContent.trim()).toBe('Show 2 older')
    })
  })

  describe('#showOlder', () => {
    const many = () => detail({ values: { showOlderLabel: 'Show 2 older attempts' }, slots: { attempts: attempts(6) } })

    test('pressing the button shows every older attempt, folded, and removes the button', async () => {
      const { element } = await mount(DownloadDetail, many())

      showOlderOf(element).click()
      await nextTick()

      expect(headingsOf(element)).toEqual(['Attempt 6', 'Attempt 5', 'Attempt 4', 'Attempt 3', 'Attempt 2', 'Attempt 1'])
      expect(openOf(element)).toEqual(['true', 'false', 'false', 'false', 'false', 'false'])
      expect(showOlderOf(element)).toBeUndefined()
    })

    test('moves the focus to the fold row of the first card it showed', async () => {
      const { element } = await mount(DownloadDetail, many())

      showOlderOf(element).focus()
      showOlderOf(element).click()
      await nextTick()

      expect(document.activeElement).toBe(cardsOf(element)[4].querySelector('header + button'))
    })

    test('the parent rendering again keeps the older attempts shown', async () => {
      const { element } = await mount(DownloadDetail, many())

      showOlderOf(element).click()
      await nextTick()
      render(DownloadDetail.render(many()), element.parentElement)
      await nextTick()

      expect(cardsOf(element)).toHaveLength(6)
    })
  })
})
