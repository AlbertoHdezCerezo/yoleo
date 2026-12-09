/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { SelectionPanelController } from '../../../src/components/common/selection_panel_controller.js'
import { BaseComponent, html, StimulusValueTypes } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import { isPopoverOpen, restorePopoverMethods, stubPopoverMethods } from '../../support/popover.js'
import * as Components from '../../../src/components/index.js'

const LABELS = {
  label: 'Selection',
  selectAllLabel: 'Select all downloads',
  cancelLabel: 'Cancel',
  actionsLabel: 'Actions',
  actionsHint: 'Tick at least one download',
  startLabel: 'Selecting downloads.',
  cancelledLabel: 'Selection cancelled.',
  returnFocusId: 'downloads-count-button'
}
const MENU = {
  slots: {
    groups: [
      { slots: { items: [{ slots: { default: 'Pause' } }, { slots: { default: 'Resume' } }] } },
      { slots: { items: [{ variant: 'danger', slots: { default: 'Remove from the list…' } }] } }
    ]
  }
}
const panel = (values = {}, args = {}) => ({
  id: 'panel',
  values: { ...LABELS, selecting: true, count: 2, total: 5, countLabel: '2 selected', ...values },
  slots: { menu: MENU },
  ...args
})

// Stimulus reports value changes from a MutationObserver; the browser fires toggle events in a task of their own.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const errorFrom = (attempt) => {
  try {
    attempt()
  } catch (error) {
    return error
  }
}

beforeEach(stubPopoverMethods)
afterEach(restorePopoverMethods)

const toolbarOf = element => element.querySelector('[role="toolbar"]')
const statusOf = element => element.querySelectorAll('[role="status"]')[0]
const cancelledOf = element => element.querySelectorAll('[role="status"]')[1]
const selectAllOf = () => document.querySelector('#panel-select-all input')
const cancelOf = () => document.getElementById('panel-cancel')
const actionsOf = () => document.getElementById('panel-actions-trigger')
const press = (target, key) => target.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))

// A list's view, as the downloads list will have: it keeps select mode and the selection, and the count bar's
// button, where the focus returns.
const calls = []
class Downloads extends BaseComponent {
  static {
    this.identifier = 'yo-test--downloads'
    this.value('selecting', StimulusValueTypes.Boolean, { default: true })
    this.value('selected', StimulusValueTypes.Number, { default: 2 })
  }

  static template () {
    return html`
      <button type="button" id="downloads-count-button">Select</button>
      ${SelectionPanelController.render(panel({ selecting: this.selecting, count: this.selected, countLabel: `${this.selected} selected` }, {
        actions: {
          selectAll: this.boundMethodToChildComponent('selectAll'),
          clear: this.boundMethodToChildComponent('clearSelection'),
          cancel: this.boundMethodToChildComponent('stopSelecting')
        }
      }))}`
  }

  selectAll (event) {
    calls.push(event.type)
    this.selectedValue = 5
  }

  clearSelection (event) {
    calls.push(event.type)
    this.selectedValue = 0
  }

  stopSelecting (event) {
    calls.push(event.type)
    this.selectedValue = 0
    this.selectingValue = false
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
    element: document.getElementById('panel')
  }
}
afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  calls.length = 0
})

describe('SelectionPanel', () => {
  beforeAll(() => register(new Application(), Components))
  // Stopping a test's application doesn't disconnect its components: a focused button keeps listening. Blurred here,
  // since this block's hooks run before mount() removes what it mounted.
  afterEach(() => document.activeElement?.blur())

  describe('constructor', () => {
    test.each(Object.keys(LABELS))('without %s raises an ArgumentError', (name) => {
      const error = errorFrom(() => SelectionPanelController.render(panel({ [name]: undefined })))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--selection-panel')
    })

    test('without a menu raises an ArgumentError', () => {
      const error = errorFrom(() => SelectionPanelController.render(panel({}, { slots: {} })))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--selection-panel')
    })

    test('with a menu of no groups raises the Menu\'s ArgumentError, though the panel adds its trigger', () => {
      const error = errorFrom(() => SelectionPanelController.render(panel({}, { slots: { menu: { slots: { groups: [] } } } })))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--menu')
    })

    test('selecting with no count label raises an ArgumentError, even with nothing selected', () => {
      const error = errorFrom(() => SelectionPanelController.render(panel({ count: 0, countLabel: '' })))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--selection-panel')
    })

    test('out of select mode needs no count label', () => {
      expect(() => SelectionPanelController.render(panel({ selecting: false, count: 0, countLabel: '' }))).not.toThrow()
    })
  })

  describe('.render', () => {
    test('is a layer at the bottom of the list area holding a toolbar named by label, with select all, the count, Cancel and Actions', async () => {
      const { element } = await mount(SelectionPanelController, panel())
      const toolbar = toolbarOf(element)

      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:absolute', 'tw:inset-x-0', 'tw:bottom-5', 'tw:pointer-events-none']))
      expect(toolbar.getAttribute('aria-label')).toBe('Selection')
      expect(toolbar.classList).toContain('tw:pointer-events-auto')
      expect(document.getElementById(selectAllOf().getAttribute('aria-labelledby')).textContent).toBe('Select all downloads')
      expect(toolbar.querySelector('[aria-hidden="true"]').textContent).toBe('2 selected')
      expect(cancelOf().textContent.trim()).toBe('Cancel')
      expect(cancelOf().dataset.variant).toBe('invisible')
      expect(cancelOf().dataset.size).toBe('small')
    })

    test('the Actions button is a small primary menu button, with the chevron, opening the menu at its right edge', async () => {
      const { element } = await mount(SelectionPanelController, panel())
      const actions = actionsOf()

      expect(actions.textContent.trim()).toBe('Actions')
      expect(actions.dataset.variant).toBe('primary')
      expect(actions.dataset.size).toBe('small')
      expect(actions.dataset.trailingAction).toBe('true')
      expect(actions.dataset.inactive).toBe('false')
      expect(actions.hasAttribute('aria-describedby')).toBe(false)
      expect(actions.getAttribute('aria-haspopup')).toBe('menu')
      expect(document.getElementById('panel-actions').getAttribute('data-yo-common--menu-align-value')).toBe('end')

      actions.click()
      await nextTick()

      expect(isPopoverOpen(element.querySelector('[role="menu"]'))).toBe(true)
    })

    test('with nothing selected, Actions is inactive, described by the hint, and its menu doesn\'t open', async () => {
      const { element } = await mount(SelectionPanelController, panel({ count: 0, countLabel: '0 selected' }))
      const actions = actionsOf()

      expect(actions.dataset.inactive).toBe('true')
      expect(actions.getAttribute('aria-disabled')).toBe('true')
      expect(document.getElementById(actions.getAttribute('aria-describedby')).textContent.trim()).toBe('Tick at least one download')

      actions.click()
      await nextTick()

      expect(isPopoverOpen(element.querySelector('[role="menu"]'))).toBe(false)
    })

    test('replaces the caller\'s own trigger, align and id on the menu with its own', async () => {
      const menu = { id: 'mine', values: { align: 'start' }, slots: { ...MENU.slots, button: { slots: { default: 'Mine' } } } }
      await mount(SelectionPanelController, panel({}, { slots: { menu } }))

      expect(actionsOf().textContent.trim()).toBe('Actions')
      expect(actionsOf().dataset.variant).toBe('primary')
      expect(document.getElementById('panel-actions').getAttribute('data-yo-common--menu-align-value')).toBe('end')
      expect(document.getElementById('mine')).toBeNull()
    })

    test('out of select mode hides the toolbar and keeps empty status regions', async () => {
      const { element } = await mount(SelectionPanelController, panel({ selecting: false, count: 0, countLabel: '' }))

      expect(toolbarOf(element).dataset.shown).toBe('false')
      expect(toolbarOf(element).classList).toContain('tw:data-[shown=false]:hidden')
      expect(statusOf(element).textContent).toBe('')
      expect(cancelledOf(element).textContent).toBe('')
    })

    test('in select mode with nothing selected, shows the toolbar and says select mode started, with the count', async () => {
      const { element } = await mount(SelectionPanelController, panel({ count: 0, countLabel: '0 selected' }))

      expect(toolbarOf(element).dataset.shown).toBe('true')
      expect(statusOf(element).textContent).toBe('Selecting downloads. 0 selected')
    })

    test('with rows selected shows the toolbar and says the count in the status region, outside the toolbar', async () => {
      const { element } = await mount(SelectionPanelController, panel())

      expect(toolbarOf(element).dataset.shown).toBe('true')
      expect(toolbarOf(element).classList).toContain('tw:data-[shown=true]:inline-flex')
      expect(statusOf(element).textContent).toBe('2 selected')
      expect(toolbarOf(element).contains(statusOf(element))).toBe(false)
      expect(toolbarOf(element).contains(cancelledOf(element))).toBe(false)
    })

    test.each([
      ['nothing', 0, false, false],
      ['some rows', 2, false, true],
      ['every row', 5, true, false]
    ])('with %s selected, select all is checked %s and indeterminate %s', async (_, count, checked, indeterminate) => {
      await mount(SelectionPanelController, panel({ count, countLabel: `${count} selected` }))

      expect(selectAllOf().checked).toBe(checked)
      expect(selectAllOf().indeterminate).toBe(indeterminate)
    })
  })

  describe('#toggleAll', () => {
    test('ticking select all from the dash dispatches select-all, which reaches the view, which selects every row', async () => {
      const { element } = await mountDownloads()

      selectAllOf().click()
      await nextTick()

      expect(calls).toEqual(['yo-common--selection-panel:select-all'])
      expect(statusOf(element).textContent).toBe('5 selected')
      expect(selectAllOf().checked).toBe(true)
    })

    test('unticking select all dispatches clear, which reaches the view, and the panel stays at 0 selected', async () => {
      const { view, element } = await mountDownloads()
      view.selectedValue = 5
      await nextTick()

      selectAllOf().click()
      await nextTick()

      expect(calls).toEqual(['yo-common--selection-panel:clear'])
      expect(toolbarOf(element).dataset.shown).toBe('true')
      expect(actionsOf().dataset.inactive).toBe('true')
    })
  })

  describe('#requestCancel', () => {
    test('Cancel dispatches cancel, which reaches the view, which ends select mode and hides the panel', async () => {
      const { element } = await mountDownloads()

      cancelOf().click()
      await nextTick()

      expect(calls).toEqual(['yo-common--selection-panel:cancel'])
      expect(toolbarOf(element).dataset.shown).toBe('false')
    })
  })

  describe('#connect', () => {
    test('makes select all the only Tab stop', async () => {
      await mount(SelectionPanelController, panel())

      expect([selectAllOf(), cancelOf(), actionsOf()].map(control => control.tabIndex)).toEqual([0, -1, -1])
    })
  })

  describe('#moveFocus', () => {
    test.each([
      ['Right from select all', 'selectAll', 'ArrowRight', 'cancel'],
      ['Right from Actions, wrapping', 'actions', 'ArrowRight', 'selectAll'],
      ['Left from select all, wrapping', 'selectAll', 'ArrowLeft', 'actions'],
      ['Left from Cancel', 'cancel', 'ArrowLeft', 'selectAll'],
      ['End', 'selectAll', 'End', 'actions'],
      ['Home', 'actions', 'Home', 'selectAll']
    ])('%s moves the focus and the Tab stop', async (_, from, key, to) => {
      await mount(SelectionPanelController, panel())
      const controls = { selectAll: selectAllOf(), cancel: cancelOf(), actions: actionsOf() }
      controls[from].focus()

      press(controls[from], key)

      expect(document.activeElement).toBe(controls[to])
      expect(Object.values(controls).filter(control => control.tabIndex === 0)).toEqual([controls[to]])
    })

    test.each(['altKey', 'ctrlKey', 'metaKey'])('leaves an arrow with %s alone', async (modifier) => {
      await mount(SelectionPanelController, panel())
      selectAllOf().focus()

      selectAllOf().dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', [modifier]: true, bubbles: true, cancelable: true }))

      expect(document.activeElement).toBe(selectAllOf())
      expect(selectAllOf().tabIndex).toBe(0)
    })

    test('leaves the keys inside the open menu to the menu', async () => {
      const { element } = await mount(SelectionPanelController, panel())
      actionsOf().click()
      await nextTick()
      const item = element.querySelector('[role="menu"] [role^="menuitem"]')
      item.focus()

      press(item, 'ArrowRight')

      expect(document.activeElement).toBe(item)
    })
  })

  describe('#trackFocus', () => {
    test('makes the control that takes the focus the Tab stop', async () => {
      await mount(SelectionPanelController, panel())

      cancelOf().focus()

      expect([selectAllOf(), cancelOf(), actionsOf()].map(control => control.tabIndex)).toEqual([-1, 0, -1])
    })
  })

  describe('#selectingValueChanged', () => {
    test('select mode ended with the focus on Cancel: says it was cancelled, and hands the focus to returnFocusId', async () => {
      const { element } = await mountDownloads()
      cancelOf().focus()

      cancelOf().click()
      await nextTick()

      expect(cancelledOf(element).textContent).toBe('Selection cancelled.')
      expect(document.activeElement).toBe(document.getElementById('downloads-count-button'))
    })

    test('select mode ended with the focus elsewhere: says it was cancelled, and leaves the focus there', async () => {
      const { view, element } = await mountDownloads()
      const elsewhere = document.createElement('button')
      document.body.append(elsewhere)
      elsewhere.focus()

      view.selectingValue = false
      await nextTick()

      expect(cancelledOf(element).textContent).toBe('Selection cancelled.')
      expect(document.activeElement).toBe(elsewhere)
      elsewhere.remove()
    })

    test('select mode started again: clears what was said, and never takes the focus', async () => {
      const { view, element } = await mountDownloads()
      view.selectingValue = false
      await nextTick()
      const select = document.getElementById('downloads-count-button')
      select.focus()

      view.selectingValue = true
      await nextTick()

      expect(cancelledOf(element).textContent).toBe('')
      expect(document.activeElement).toBe(select)
    })

    test('says nothing when the panel first connects', async () => {
      const { element } = await mount(SelectionPanelController, panel({ selecting: false, count: 0, countLabel: '' }))

      expect(cancelledOf(element).textContent).toBe('')
    })
  })
})
