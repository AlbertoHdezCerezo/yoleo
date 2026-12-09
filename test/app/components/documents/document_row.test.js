/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { icons } from '../../../../src/lib/ui_framework/components/icons.js'
import StateLabel from '../../../../src/lib/ui_framework/components/state_label.js'
import DocumentRow from '../../../../src/app/components/documents/document_row.js'
import { BaseComponent, StimulusValueTypes } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { FakeResizeObserver } from '../../../support/resize_observer.js'
import * as Components from '../../../../src/app/components/index.js'

const TITLE = 'Quarterly letter, Q2'
const GROUPS = [
  { slots: { items: [{ slots: { default: 'Open the source link', leadingVisual: { values: { name: 'external' } } } }] } },
  { slots: { items: [{ variant: 'danger', slots: { default: 'Delete for good…', leadingVisual: { values: { name: 'x' } } } }] } }
]

/** Every state's inline actions, by name, with their labels and icons. */
const INLINE_ACTIONS = {
  onYourRemarkable: [['rename', 'Rename', 'pencil'], ['move', 'Move', 'folder-move']],
  nearing50Days: [['rename', 'Rename', 'pencil'], ['move', 'Move', 'folder-move']],
  gone: [['sendAgain', 'Send again', 'retry']],
  untraceable: [['sendAgain', 'Send again', 'retry']]
}
const ON_THE_REMARKABLE = ['onYourRemarkable', 'nearing50Days']

/**
 * What a view passes for a document in that state: a folder while on the reMarkable, an explanation when the state
 * needs one, the state's inline actions running the view's methods, and anything else on top.
 *
 * @param {(name: string) => object} bound the view's method of that name
 * @param {string} state
 * @param {object} [options]
 * @returns {object} itemWith's options
 */
const documentIn = (bound, state, options = {}) => ({
  id: 'document-42',
  title: TITLE,
  ...(ON_THE_REMARKABLE.includes(state) && { folder: '/YoLeo/Letters' }),
  facts: 'PDF · 410 KB · 6 pages',
  word: 'Word',
  sent: 'Sent 2 Oct',
  ...(state !== 'onYourRemarkable' && { explanation: 'Tracked for 3 more days.' }),
  selectLabel: `Select ${TITLE}`,
  actions: Object.fromEntries(INLINE_ACTIONS[state].map(([name, label]) => [name, { label, press: bound(name) }])),
  menu: { label: 'More actions', groups: GROUPS },
  ...options
})

// The view the rows sit in, as the Documents list is: it records what its rows report.
const reported = []
let rowsOf = () => []
class Documents extends BaseComponent {
  static {
    this.identifier = 'yo-test--documents'
    this.value('selecting', StimulusValueTypes.Boolean, { default: false })
  }

  static template () {
    return Components.Ui.List.render({ aria: { label: 'Documents' }, selecting: this.selecting, slots: { items: rowsOf(this) } })
  }

  rename () { reported.push('rename') }
  move () { reported.push('move') }
  sendAgain () { reported.push('sendAgain') }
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
  application.register(Documents.identifier, Documents)
  render(Documents.render({ values: { selecting } }), container)
  await application.start()
  return container.querySelector('[data-controller="yo-ui--list-item"]')
}

/** Mounts one row of a document in that state, with what a view passes and the options on top, in a list. */
const mountRow = (state, options = {}, list = {}) => mountRows(view => [
  DocumentRow.forDocument(state).itemWith(documentIn(name => view.boundMethodToChildComponent(name), state, options))
], list)

const errorFrom = (call) => {
  try {
    call()
  } catch (error) {
    return error
  }
}

/** One of the view's methods, named as `boundMethodToChildComponent()` names it, for rules that raise before rendering. */
const boundTo = method => ({ identifier: Documents.identifier, method })

/** The error itemWith raises for a document in that state with the options on top. */
const itemErrorFor = (state, options) => errorFrom(() => DocumentRow.forDocument(state).itemWith(documentIn(boundTo, state, options)))

const shapesOf = icon => [...icon.children].map(child => child.outerHTML).join('')
const descriptionsOf = row => [...row.querySelectorAll('[data-controller="yo-ui--list-item-description"]')]
const lineTextOf = line => line.textContent.replace(/\s+/g, ' ').trim()
const thumbnailOf = row => row.querySelector('[data-controller="yo-ui--document-thumbnail"]')
const trailingButtonsOf = row => [...row.querySelectorAll('[data-controller="yo-ui--icon-button"]:not([aria-haspopup])')]
const moreOf = row => row.querySelector('[aria-haspopup="menu"]')
const nameOf = button => document.getElementById(button.getAttribute('aria-labelledby')).textContent.trim()

describe('DocumentRow', () => {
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

  describe('.forDocument', () => {
    test('gives a row for each document state', () => {
      StateLabel.documentStates.forEach(state => expect(DocumentRow.forDocument(state)).toBeInstanceOf(DocumentRow))
    })

    // failed is a download's state
    test.each(['failed', 'inTheTrash', 'toString'])('raises an ArgumentError for %s', state => {
      const error = errorFrom(() => DocumentRow.forDocument(state))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.state).toBe(state)
    })
  })

  describe('#itemWith', () => {
    test('draws the sheet, the title, the folder, the facts and the state line in the state\'s tone', async () => {
      const row = await mountRow('onYourRemarkable', { word: 'On your reMarkable', sent: 'Sent today' })
      const [folder, facts, state] = descriptionsOf(row)

      expect(thumbnailOf(row).dataset.size).toBe('small')
      expect(thumbnailOf(row).textContent.trim()).toBe('')
      expect(row.querySelector('#document-42-title').textContent).toContain(TITLE)
      expect(descriptionsOf(row)).toHaveLength(3)
      expect(shapesOf(folder.querySelector('svg'))).toBe(icons.folder)
      expect(folder.dataset.path).toBe('true')
      expect(folder.textContent).toContain('/YoLeo/Letters')
      expect(shapesOf(facts.querySelector('svg'))).toBe(icons.file)
      expect(lineTextOf(facts)).toBe('PDF · 410 KB · 6 pages')
      expect(state.dataset.tone).toBe('success')
      expect(shapesOf(state.querySelector('svg'))).toBe(icons.check)
      expect(lineTextOf(state)).toBe('On your reMarkable · Sent today')
    })

    test('draws the format tile when given a format', async () => {
      const row = await mountRow('onYourRemarkable', { format: 'EPUB' })

      expect(thumbnailOf(row).textContent.trim()).toBe('EPUB')
    })

    test('draws a document nearing 50 days with its folder, then its explanation as a last line that wraps', async () => {
      const row = await mountRow('nearing50Days')
      const [folder, , state, explanation] = descriptionsOf(row)

      expect(folder.dataset.path).toBe('true')
      expect(state.dataset.tone).toBe('attention')
      expect(lineTextOf(explanation)).toBe('Tracked for 3 more days.')
      expect(explanation.dataset.wrap).toBe('true')
      expect(explanation.querySelector('svg')).toBeNull()
    })

    test.each([
      ['gone', 'danger', 'no-access'],
      ['untraceable', 'muted', 'question']
    ])('draws a %s document without a folder: its facts, its state line and its explanation', async (state, tone, iconName) => {
      const row = await mountRow(state, { explanation: 'Deleted on the tablet or in the cloud.' })
      const [facts, stateLine, explanation] = descriptionsOf(row)

      expect(descriptionsOf(row)).toHaveLength(3)
      expect(shapesOf(facts.querySelector('svg'))).toBe(icons.file)
      expect(stateLine.dataset.tone).toBe(tone)
      expect(shapesOf(stateLine.querySelector('svg'))).toBe(icons[iconName])
      expect(lineTextOf(explanation)).toBe('Deleted on the tablet or in the cloud.')
      expect(explanation.dataset.wrap).toBe('true')
    })

    test.each([
      ['onYourRemarkable', 'false'],
      ['nearing50Days', 'false'],
      ['gone', 'true'],
      ['untraceable', 'true']
    ])('dims a %s row: %s', async (state, dimmed) => {
      const row = await mountRow(state)

      expect(row.dataset.dimmed).toBe(dimmed)
    })

    test.each(Object.entries(INLINE_ACTIONS))('draws a %s document\'s inline actions with their labels and icons, ' +
      'described by the title, and a press runs the view\'s method', async (state, actions) => {
      const row = await mountRow(state)
      const buttons = trailingButtonsOf(row)

      expect(buttons.map(nameOf)).toEqual(actions.map(([, label]) => label))
      buttons.forEach((button, index) => {
        expect(shapesOf(button.querySelector('svg'))).toBe(icons[actions[index][2]])
        expect(button.getAttribute('aria-describedby')).toContain('document-42-title')
        button.click()
      })
      expect(reported).toEqual(actions.map(([name]) => name))
    })

    test.each(Object.keys(INLINE_ACTIONS))('draws a %s document with inline: false without inline actions, but with More', async state => {
      const row = await mountRow(state, { inline: false, actions: {} })

      expect(trailingButtonsOf(row)).toEqual([])
      expect(moreOf(row)).not.toBeNull()
    })

    test('draws More named by the menu\'s label and described by the title, with the view\'s groups', async () => {
      const row = await mountRow('onYourRemarkable', { menu: { label: 'Row actions', groups: GROUPS } })
      const more = moreOf(row)
      const menu = document.getElementById(more.getAttribute('aria-controls'))

      expect(nameOf(more)).toBe('Row actions')
      expect(shapesOf(more.querySelector('svg'))).toBe(icons.more)
      expect(more.getAttribute('aria-describedby')).toContain('document-42-title')
      expect([...menu.querySelectorAll('[role="menuitem"]')].map(item => item.textContent.trim())).toEqual(['Open the source link', 'Delete for good…'])
      expect(more.closest('[data-controller="yo-ui--menu"]').getAttribute('data-yo-ui--menu-align-value')).toBe('end')
    })

    test('passes selected and current to the row, and, in select mode, names its checkbox by the select label', async () => {
      const row = await mountRow('gone', { selected: true, current: true }, { selecting: true })

      expect(row.dataset.selected).toBe('true')
      expect(row.dataset.current).toBe('true')
      expect(row.getAttribute('aria-current')).toBe('true')
      expect(row.querySelector('input[type="checkbox"]').checked).toBe(true)
      expect(row.querySelector('label').textContent.trim()).toBe(`Select ${TITLE}`)
    })

    test('leaves a row unselected and not current by default', async () => {
      const row = await mountRow('onYourRemarkable')

      expect(row.dataset.selected).toBe('false')
      expect(row.dataset.current).toBe('false')
      expect(row.hasAttribute('aria-current')).toBe(false)
    })

    test('makes the title open the document, and passes open to the row', async () => {
      const row = await mountRows(view => [DocumentRow.forDocument('onYourRemarkable').itemWith(documentIn(name => view.boundMethodToChildComponent(name), 'onYourRemarkable', {
        open: view.boundMethodToChildComponent('show')
      }))])

      row.querySelector('#document-42-title').closest('button').click()

      expect(reported).toEqual(['open'])
    })

    test('in select mode, passes select to the row\'s checkbox', async () => {
      const row = await mountRows(view => [DocumentRow.forDocument('onYourRemarkable').itemWith(documentIn(name => view.boundMethodToChildComponent(name), 'onYourRemarkable', {
        select: view.boundMethodToChildComponent('toggle')
      }))], { selecting: true })

      row.querySelector('input[type="checkbox"]').click()

      expect(reported).toEqual([['select', true]])
    })

    test.each([
      ['onYourRemarkable', { folder: undefined }, 'folderIsGivenWhileOnTheRemarkable'],
      ['nearing50Days', { folder: undefined }, 'folderIsGivenWhileOnTheRemarkable'],
      ['gone', { folder: '/YoLeo' }, 'folderIsOnlyForADocumentOnTheRemarkable'],
      ['untraceable', { folder: '/YoLeo' }, 'folderIsOnlyForADocumentOnTheRemarkable'],
      ['nearing50Days', { explanation: undefined }, 'explanationIsGivenWhenTheStateNeedsOne'],
      ['gone', { explanation: undefined }, 'explanationIsGivenWhenTheStateNeedsOne'],
      ['untraceable', { explanation: undefined }, 'explanationIsGivenWhenTheStateNeedsOne'],
      ['onYourRemarkable', { explanation: 'Tracked for 3 more days.' }, 'explanationIsOnlyForAStateThatNeedsOne']
    ])('refuses a %s document with %o', (state, options, rule) => {
      const error = itemErrorFor(state, options)

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.state).toBe(state)
      expect(error.rule).toBe(rule)
    })

    test.each([
      ['without one of its inline actions', 'onYourRemarkable', { actions: { rename: { label: 'Rename', press: boundTo('rename') } } }, 'move'],
      ['with an inline action without its label', 'gone', { actions: { sendAgain: { press: boundTo('sendAgain') } } }, 'sendAgain'],
      ['with an inline action without its press', 'gone', { actions: { sendAgain: { label: 'Send again' } } }, 'sendAgain']
    ])('refuses a document %s', (_, state, options, action) => {
      const error = itemErrorFor(state, options)

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.rule).toBe('everyInlineActionHasItsLabelAndPress')
      expect(error.action).toBe(action)
    })

    test.each([
      ['onYourRemarkable', 'sendAgain'],
      ['gone', 'rename'],
      ['untraceable', 'move']
    ])('refuses a %s document with the %s action, which its row does not show', (state, action) => {
      const extra = { [action]: { label: 'Word', press: boundTo(action) } }
      const error = itemErrorFor(state, { actions: { ...documentIn(boundTo, state).actions, ...extra } })

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.rule).toBe('noActionIsGivenThatTheRowDoesNotShow')
      expect(error.action).toBe(action)
    })

    test('refuses inline actions with inline: false, as the side panel leaves them to the menu', () => {
      const error = itemErrorFor('nearing50Days', { inline: false })

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.rule).toBe('noActionIsGivenThatTheRowDoesNotShow')
      expect(error.action).toBe('rename')
    })
  })
})
