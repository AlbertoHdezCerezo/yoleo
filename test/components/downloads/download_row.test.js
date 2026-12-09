/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { icons } from '../../../src/components/common/icons.js'
import StateLabel from '../../../src/components/common/state_label.js'
import DownloadRow from '../../../src/components/downloads/download_row.js'
import { BaseComponent, StimulusValueTypes } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { FakeResizeObserver } from '../../support/resize_observer.js'
import * as Components from '../../../src/components/index.js'

const TITLE = 'Attention Is All You Need'
const GROUPS = [
  { slots: { items: [{ slots: { default: 'Open the link', leadingVisual: { values: { name: 'external' } } } }] } },
  { slots: { items: [{ variant: 'danger', slots: { default: 'Remove from the list', leadingVisual: { values: { name: 'trash' } } } }] } }
]

/** Every state's inline actions, by name, with their labels and icons. */
const INLINE_ACTIONS = {
  reading: [['pause', 'Pause', 'pause'], ['cancel', 'Cancel', 'x']],
  sending: [],
  queued: [['cancel', 'Cancel', 'x']],
  paused: [['resume', 'Resume', 'play'], ['cancel', 'Cancel', 'x']],
  cancelled: [['sendAgain', 'Send again', 'retry']],
  interrupted: [['resume', 'Resume', 'play'], ['cancel', 'Cancel', 'x']],
  failed: [['tryAgain', 'Try again', 'retry']],
  onYourRemarkable: [['openInDocuments', 'Open in Documents', 'file']]
}
const UNDER_WAY = ['reading', 'sending', 'paused', 'interrupted']

/**
 * What a view passes for a download in that state: progress while under way, a reason when failed, the state's
 * inline actions running the view's methods, and anything else on top.
 *
 * @param {(name: string) => object} bound the view's method of that name
 * @param {string} state
 * @param {object} [options]
 * @returns {object} itemWith's options
 */
const downloadIn = (bound, state, options = {}) => ({
  id: 'download-17',
  title: TITLE,
  link: 'arxiv.org/pdf/1706.03762',
  word: 'Word',
  facts: 'PDF · 2.2 MB · /YoLeo',
  ...(UNDER_WAY.includes(state) && { progress: 30, progressText: '30%' }),
  ...(state === 'failed' && { reason: 'The website refused access (403).' }),
  selectLabel: `Select ${TITLE}`,
  actions: Object.fromEntries(INLINE_ACTIONS[state].map(([name, label]) => [name, { label, press: bound(name) }])),
  menu: { label: 'More actions', groups: GROUPS },
  ...options
})

// The view the rows sit in, as the Downloads list is: it records what its rows report.
const reported = []
let rowsOf = () => []
class Downloads extends BaseComponent {
  static {
    this.identifier = 'yo-test--downloads'
    this.value('selecting', StimulusValueTypes.Boolean, { default: false })
  }

  static template () {
    return Components.Common.List.render({ aria: { label: 'Downloads' }, selecting: this.selecting, slots: { items: rowsOf(this) } })
  }

  pause () { reported.push('pause') }
  cancel () { reported.push('cancel') }
  resume () { reported.push('resume') }
  sendAgain () { reported.push('sendAgain') }
  tryAgain () { reported.push('tryAgain') }
  openInDocuments () { reported.push('openInDocuments') }
  toggle (event) { reported.push(['select', event.detail.selected]) }
  show () { reported.push('open') }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []

/**
 * Mounts the view with the rows it builds, and gives the first row's element.
 *
 * @param {(view: object) => object[]} rows ListItem options, from the view's render arguments
 * @param {object} [options]
 * @param {boolean} [options.selecting] whether the list is in select mode
 * @returns {Promise<Element>}
 */
const mountRows = async (rows, { selecting = false } = {}) => {
  rowsOf = rows
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Downloads.identifier, Downloads)
  render(Downloads.render({ values: { selecting } }), container)
  await application.start()
  return container.querySelector('[data-controller="yo-common--list-item"]')
}

/** Mounts one row of a download in that state, with what a view passes and the options on top. */
const mountRow = (state, options = {}, list = {}) => mountRows(view => [
  DownloadRow.forDownload(state).itemWith(downloadIn(name => view.boundMethodToChildComponent(name), state, options))
], list)

const errorFrom = (call) => {
  try {
    call()
  } catch (error) {
    return error
  }
}

/** One of the view's methods, named as `boundMethodToChildComponent()` names it, for rules that raise before rendering. */
const boundTo = method => ({ identifier: Downloads.identifier, method })

/** The error itemWith raises for a download in that state with the options on top. */
const itemErrorFor = (state, options) => errorFrom(() => DownloadRow.forDownload(state).itemWith(downloadIn(boundTo, state, options)))

const shapesOf = icon => [...icon.children].map(child => child.outerHTML).join('')
const descriptionsOf = row => [...row.querySelectorAll('[data-controller="yo-common--list-item-description"]')]
const lineTextOf = line => line.textContent.replace(/\s+/g, ' ').trim()
const trailingButtonsOf = row => [...row.querySelectorAll('[data-controller="yo-common--icon-button"]:not([aria-haspopup])')]
const moreOf = row => row.querySelector('[aria-haspopup="menu"]')
const nameOf = button => document.getElementById(button.getAttribute('aria-labelledby')).textContent.trim()
const barOf = row => row.querySelector('[role="progressbar"]')

describe('DownloadRow', () => {
  beforeAll(() => {
    window.ResizeObserver = FakeResizeObserver
  })

  afterEach(() => {
    views.splice(0).forEach(({ application, container }) => {
      application.stop()
      container.remove()
    })
    reported.length = 0
  })

  describe('.forDownload', () => {
    test('gives a row for each download state', () => {
      StateLabel.downloadStates.forEach(state => expect(DownloadRow.forDownload(state)).toBeInstanceOf(DownloadRow))
    })

    // gone is a document's state
    test.each(['gone', 'waitingForTheCloud', 'toString'])('raises an ArgumentError for %s', state => {
      const error = errorFrom(() => DownloadRow.forDownload(state))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.state).toBe(state)
    })
  })

  describe('#inlineActions', () => {
    test.each([
      ['reading', ['pause', 'cancel']],
      ['sending', []],
      ['failed', ['tryAgain']],
      ['onYourRemarkable', ['openInDocuments']]
    ])('a %s row shows %j on its title\'s line', (state, actions) => {
      expect(DownloadRow.forDownload(state).inlineActions).toEqual(actions)
    })
  })

  describe('#itemWith', () => {
    test('draws the title, the link line and the state line in the state\'s tone', async () => {
      const row = await mountRow('failed', { word: 'Failed', facts: 'PDF · /YoLeo · 10:48' })
      const [link, state] = descriptionsOf(row)

      expect(row.querySelector('#download-17-title').textContent).toContain(TITLE)
      expect(shapesOf(link.querySelector('svg'))).toBe(icons.link)
      expect(lineTextOf(link)).toBe('arxiv.org/pdf/1706.03762')
      expect(link.dataset.wrap).toBe('false')
      expect(state.dataset.tone).toBe('danger')
      expect(shapesOf(state.querySelector('svg'))).toBe(icons['no-access'])
      expect(lineTextOf(state)).toBe('Failed · PDF · /YoLeo · 10:48')
    })

    test.each([
      ['reading', 'true'],
      ['sending', 'true'],
      ['queued', 'true'],
      ['paused', 'true'],
      ['interrupted', 'true'],
      ['failed', 'false'],
      ['cancelled', 'false'],
      ['onYourRemarkable', 'false']
    ])('raises a %s row: %s', async (state, prominent) => {
      const row = await mountRow(state)

      expect(row.dataset.prominent).toBe(prominent)
    })

    test.each([
      ['reading', 'false'],
      ['sending', 'false'],
      ['paused', 'true'],
      ['interrupted', 'false']
    ])('draws a %s download\'s bar, paused %s, named by the title, with its percentage beside it', async (state, paused) => {
      const row = await mountRow(state, { progress: 64, progressText: '64%' })
      const bar = barOf(row)
      const percentage = bar.nextElementSibling

      expect(bar.getAttribute('aria-valuenow')).toBe('64')
      expect(bar.getAttribute('aria-label')).toBe(TITLE)
      expect(bar.getAttribute('aria-valuetext')).toBe('64%')
      expect(bar.dataset.size).toBe('small')
      expect(bar.dataset.paused).toBe(paused)
      expect(percentage.textContent.trim()).toBe('64%')
      expect(percentage.getAttribute('aria-hidden')).toBe('true')
      expect(descriptionsOf(row)).toHaveLength(2)
    })

    test('draws a failed download\'s reason as a third line that wraps, with no bar', async () => {
      const row = await mountRow('failed')
      const reason = descriptionsOf(row)[2]

      expect(lineTextOf(reason)).toBe('The website refused access (403).')
      expect(reason.dataset.wrap).toBe('true')
      expect(reason.querySelector('svg')).toBeNull()
      expect(barOf(row)).toBeNull()
    })

    test.each(['queued', 'cancelled', 'onYourRemarkable'])('draws a %s download with no third line', async state => {
      const row = await mountRow(state)

      expect(descriptionsOf(row)).toHaveLength(2)
      expect(barOf(row)).toBeNull()
    })

    test.each(Object.entries(INLINE_ACTIONS))('draws a %s download\'s inline actions with their labels and icons, ' +
      'described by the title, and a press runs the view\'s method', async (state, actions) => {
      const row = await mountRow(state)
      const buttons = trailingButtonsOf(row)

      expect(buttons.map(nameOf)).toEqual(actions.map(([, label]) => label))
      buttons.forEach((button, index) => {
        expect(shapesOf(button.querySelector('svg'))).toBe(icons[actions[index][2]])
        expect(button.getAttribute('aria-describedby')).toContain('download-17-title')
        button.click()
      })
      expect(reported).toEqual(actions.map(([name]) => name))
    })

    test('draws More named by the menu\'s label and described by the title, with the view\'s groups', async () => {
      const row = await mountRow('onYourRemarkable', { menu: { label: 'Row actions', groups: GROUPS } })
      const more = moreOf(row)
      const menu = document.getElementById(more.getAttribute('aria-controls'))

      expect(nameOf(more)).toBe('Row actions')
      expect(shapesOf(more.querySelector('svg'))).toBe(icons.more)
      expect(more.getAttribute('aria-describedby')).toContain('download-17-title')
      expect([...menu.querySelectorAll('[role="menuitem"]')].map(item => item.textContent.trim())).toEqual(['Open the link', 'Remove from the list'])
      expect(more.closest('[data-controller="yo-common--menu"]').getAttribute('data-yo-common--menu-align-value')).toBe('end')
    })

    test('passes selected and current to the row, and names its checkbox by the select label', async () => {
      const row = await mountRow('failed', { selected: true, current: true }, { selecting: true })

      expect(row.dataset.selected).toBe('true')
      expect(row.dataset.current).toBe('true')
      expect(row.getAttribute('aria-current')).toBe('true')
      expect(row.querySelector('input[type="checkbox"]').checked).toBe(true)
      expect(row.querySelector('label').textContent.trim()).toBe(`Select ${TITLE}`)
    })

    test('leaves a row unselected and not current by default', async () => {
      const row = await mountRow('failed')

      expect(row.dataset.selected).toBe('false')
      expect(row.dataset.current).toBe('false')
      expect(row.hasAttribute('aria-current')).toBe(false)
    })

    test('makes the title open the download, and passes open to the row', async () => {
      const row = await mountRows(view => [DownloadRow.forDownload('failed').itemWith(downloadIn(name => view.boundMethodToChildComponent(name), 'failed', {
        open: view.boundMethodToChildComponent('show')
      }))])

      row.querySelector('#download-17-title').closest('button').click()

      expect(reported).toEqual(['open'])
    })

    test('in select mode, passes select to the row\'s checkbox', async () => {
      const row = await mountRows(view => [DownloadRow.forDownload('failed').itemWith(downloadIn(name => view.boundMethodToChildComponent(name), 'failed', {
        select: view.boundMethodToChildComponent('toggle')
      }))], { selecting: true })

      row.querySelector('input[type="checkbox"]').click()

      expect(reported).toEqual([['select', true]])
    })

    test.each([
      ['reading', { progress: undefined }, 'progressIsGivenWhileUnderWay'],
      ['paused', { progressText: undefined }, 'progressIsGivenWhileUnderWay'],
      ['queued', { progress: 30 }, 'progressIsOnlyForADownloadUnderWay'],
      ['failed', { progressText: '30%' }, 'progressIsOnlyForADownloadUnderWay'],
      ['failed', { reason: undefined }, 'reasonIsGivenWhenFailed'],
      ['cancelled', { reason: 'Cancelled by you.' }, 'reasonIsOnlyForAFailedDownload']
    ])('refuses a %s download with %o', (state, options, rule) => {
      const error = itemErrorFor(state, options)

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.state).toBe(state)
      expect(error.rule).toBe(rule)
    })

    test.each([
      ['without one of its inline actions', 'reading', { actions: { pause: { label: 'Pause', press: boundTo('pause') } } }, 'cancel'],
      ['with an inline action without its label', 'failed', { actions: { tryAgain: { press: boundTo('tryAgain') } } }, 'tryAgain'],
      ['with an inline action without its press', 'failed', { actions: { tryAgain: { label: 'Try again' } } }, 'tryAgain']
    ])('refuses a download %s', (_, state, options, action) => {
      const error = itemErrorFor(state, options)

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.rule).toBe('everyInlineActionHasItsLabelAndPress')
      expect(error.action).toBe(action)
    })

    test.each([
      ['sending', 'pause'],
      ['queued', 'pause'],
      ['failed', 'sendAgain'],
      ['onYourRemarkable', 'tryAgain']
    ])('refuses a %s download with the %s action, which its state does not show', (state, action) => {
      const extra = { [action]: { label: 'Word', press: boundTo(action) } }
      const error = itemErrorFor(state, { actions: { ...downloadIn(boundTo, state).actions, ...extra } })

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.rule).toBe('noActionIsGivenThatTheStateDoesNotShow')
      expect(error.action).toBe(action)
    })
  })
})
