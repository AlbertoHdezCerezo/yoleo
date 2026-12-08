/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import ListItem from '../../../src/components/common/list_item_controller.js'
import { BaseComponent, html, StimulusValueTypes } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { mount } from '../../support/components.js'
import { FakeResizeObserver } from '../../support/resize_observer.js'
import * as Components from '../../../src/components/index.js'

const TITLE = 'Annual report 2025'
const ROW = { id: 'download-7', slots: { default: TITLE } }
const SELECTABLE = { ...ROW, values: { selectLabel: `Select ${TITLE}` } }
const SELECTING = { ...ROW, values: { selectLabel: `Select ${TITLE}`, selecting: true } }
const PAUSE = { values: { label: 'Pause' }, slots: { icon: { values: { name: 'pause' } } } }
const CANCEL = { values: { label: 'Cancel' }, slots: { icon: { values: { name: 'x' } } } }
const MENU = {
  values: { align: 'end' },
  slots: {
    iconButton: { variant: 'invisible', size: 'small', values: { label: 'More actions' }, slots: { icon: { values: { name: 'more' } } } },
    groups: [{ slots: { items: [{ slots: { default: 'Send again' } }] } }]
  }
}

// Stimulus reports value changes from a MutationObserver; the title measures itself on the next frame.
const nextTick = () => new Promise(resolve => setTimeout(resolve))
const nextFrame = () => new Promise(resolve => window.requestAnimationFrame(resolve))

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const titleOf = element => element.querySelector('[id$="-title"]')
const wordsOf = element => element.querySelector('[data-yo-common--list-item-title-target="words"]')
const tooltipOf = element => element.querySelector('#download-7-title-tooltip')
const checkboxOf = element => element.querySelector('[data-controller="yo-common--checkbox"]')
const titleButtonOf = element => element.querySelector('button:not([data-controller])')
const trailingOf = element => titleOf(element).closest('.tw\\:flex.tw\\:items-start').lastElementChild
const iconButtonsOf = element => [...element.querySelectorAll('[data-controller="yo-common--icon-button"]')]

/**
 * Stands in for the layout: the title's words are `content` px tall in `room` px (two lines), for every span (the
 * words are rendered again when the tooltip wraps them), and the title is told so.
 *
 * @param {Element} row
 * @param {{ content: number, room: number }} heights
 */
const measureTitle = async (row, { content, room }) => {
  Object.defineProperty(window.HTMLSpanElement.prototype, 'scrollHeight', { configurable: true, get: () => content })
  Object.defineProperty(window.HTMLSpanElement.prototype, 'clientHeight', { configurable: true, get: () => room })
  FakeResizeObserver.resize(wordsOf(row))
  await nextFrame()
  await nextTick()
}

// The view the rows sit in, as the Downloads list is: it records the events its rows report.
const reported = []
class Downloads extends BaseComponent {
  static {
    this.identifier = 'yo-test--downloads'
    this.value('selecting', StimulusValueTypes.Boolean, { default: false })
  }

  static template () {
    return Components.Common.List.render({
      selecting: this.selecting,
      slots: {
        items: [{
          ...SELECTABLE,
          values: { ...SELECTABLE.values, interactive: true },
          slots: { ...SELECTABLE.slots, trailingActions: [PAUSE] },
          actions: { select: this.boundMethodToChildComponent('toggle'), open: this.boundMethodToChildComponent('show') }
        }]
      }
    })
  }

  toggle (event) {
    reported.push(['select', event.detail.selected])
  }

  show () {
    reported.push(['open'])
  }
}

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []
const mountView = async ({ selecting = false } = {}) => {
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

afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  reported.length = 0
  delete window.HTMLSpanElement.prototype.scrollHeight
  delete window.HTMLSpanElement.prototype.clientHeight
  delete window.HTMLElement.prototype.showPopover
  delete window.HTMLElement.prototype.hidePopover
})

describe('ListItem', () => {
  beforeAll(() => {
    window.ResizeObserver = FakeResizeObserver
    register(new Application(), Components)
  })

  describe('constructor', () => {
    test.each([
      ['a leading visual with a thumbnail', { slots: { default: TITLE, leadingVisual: { values: { name: 'file' } }, thumbnail: 'cover' } }],
      ['selected without a select label', { selected: true, slots: { default: TITLE } }],
      ['selecting without a select label', { values: { selecting: true }, slots: { default: TITLE } }],
      ['expandable without being interactive', { values: { expandable: true }, slots: { default: TITLE } }],
      ['a panel on a row that is not expandable', { values: { interactive: true }, slots: { default: TITLE, panel: 'Name' } }],
      ['a missing title', {}],
      ['a div', { tag: 'div', slots: { default: TITLE } }]
    ])('refuses %s', (_, args) => {
      const error = errorFrom(() => ListItem.render(args))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--list-item')
    })

    test('refuses descriptions that are not ListItemDescription options', () => {
      const error = errorFrom(() => ListItem.render({ slots: { default: TITLE, descriptions: [{ values: { level: 2 } }] } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--list-item-description')
    })

    test('refuses a trailing menu that is not Menu options', () => {
      const error = errorFrom(() => ListItem.render({ slots: { default: TITLE, trailingMenu: { values: { label: 'More' } } } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--menu')
    })
  })

  describe('.render', () => {
    test('renders an li on the page colour, neither selected nor current, with a line under it', async () => {
      const { element } = await mount(ListItem, ROW)

      expect(element.localName).toBe('li')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:group/item', 'tw:relative', 'tw:border-b', 'tw:border-line']))
      expect(element.dataset).toEqual(expect.objectContaining({ prominent: 'false', selected: 'false', current: 'false', dimmed: 'false' }))
      expect(element.classList).not.toContain('tw:bg-surface')
      expect(element.hasAttribute('aria-current')).toBe(false)
    })

    test('the title is a large ListItemTitle, with the row\'s id and no title attribute', async () => {
      const { element } = await mount(ListItem, ROW)

      expect(titleOf(element).id).toBe('download-7-title')
      expect(titleOf(element).dataset).toEqual(expect.objectContaining({ controller: 'yo-common--list-item-title', size: 'large', weight: 'normal' }))
      expect(titleOf(element).classList).toContain('tw:z-10')
      expect(titleOf(element).textContent).toBe(TITLE)
      expect(element.querySelector('[title]')).toBeNull()
    })

    test('places the leading and trailing visuals on the title\'s first line, or in the middle of the row with ' +
      'visualAlignment center', async () => {
      const visuals = { ...ROW.slots, leadingVisual: { values: { name: 'globe' } }, trailingVisual: { values: { name: 'chevron-right' } } }
      const onTheTitle = (await mount(ListItem, { ...ROW, slots: visuals })).element
      const centred = (await mount(ListItem, { ...ROW, id: 'download-8', visualAlignment: 'center', slots: visuals })).element
      const holdersOf = element => [...element.querySelectorAll('svg')].map(svg => svg.closest('span[class*="visual-alignment"]'))

      expect(onTheTitle.dataset.visualAlignment).toBe('title')
      expect(centred.dataset.visualAlignment).toBe('center')
      holdersOf(centred).forEach(holder => expect([...holder.classList]).toEqual(expect.arrayContaining([
        'tw:group-data-[visual-alignment=title]/item:mt-1', 'tw:group-data-[visual-alignment=center]/item:self-center'
      ])))
      expect(holdersOf(centred)).toHaveLength(2)
    })

    test('prominent, sits on white', async () => {
      const { element } = await mount(ListItem, { ...ROW, prominent: true })

      expect(element.dataset.prominent).toBe('true')
      expect(element.classList).toContain('tw:bg-surface')
    })

    test('selected, gets the sunk fill unless current, and its checkbox is ticked', async () => {
      const { element } = await mount(ListItem, { ...SELECTING, selected: true })

      expect(element.dataset.selected).toBe('true')
      expect(element.classList).toContain('tw:data-[selected=true]:not-data-[current=true]:bg-sunk')
      expect(checkboxOf(element).querySelector('input').checked).toBe(true)
    })

    test('current, gets the sunk fill, aria-current and the ink bar', async () => {
      const { element } = await mount(ListItem, { ...ROW, current: true })

      expect(element.dataset.current).toBe('true')
      expect(element.classList).toContain('tw:data-[current=true]:bg-sunk')
      expect(element.getAttribute('aria-current')).toBe('true')
      expect(element.firstElementChild.className).toBe('tw:absolute tw:inset-y-0 tw:left-0 tw:w-1 tw:bg-ink')
      expect(element.firstElementChild.getAttribute('aria-hidden')).toBe('true')
    })

    test('dimmed, dims the title\'s line only: not the descriptions, the extra, the cover or the visuals', async () => {
      const { element } = await mount(ListItem, {
        ...SELECTABLE,
        dimmed: true,
        slots: {
          ...SELECTABLE.slots,
          thumbnail: html`<img alt="">`,
          descriptions: ['PDF · 2.8 MB'],
          extra: html`<button>Open</button>`,
          trailingActions: [PAUSE],
          trailingVisual: { values: { name: 'chevron-right' } }
        }
      })
      const dimmedElements = [...element.querySelectorAll('[class*="opacity-70"]')]
      const [titleLine] = dimmedElements

      expect(element.dataset.dimmed).toBe('true')
      expect(dimmedElements).toHaveLength(1)
      expect(titleLine.classList).toContain('tw:group-data-[dimmed=true]/item:opacity-70')
      expect(titleLine.contains(titleOf(element))).toBe(true)
      expect(titleLine.contains(iconButtonsOf(element)[0])).toBe(true)
      expect(titleLine.contains(element.querySelector('[data-controller="yo-common--list-item-description"]'))).toBe(false)
      expect(titleLine.contains(element.querySelector('button:not([data-controller])'))).toBe(false)
      expect(titleLine.contains(element.querySelector('img'))).toBe(false)
      expect(titleLine.contains(element.querySelector('[data-yo-common--icon-name-value="chevron-right"]'))).toBe(false)
    })

    test('dimmed in select mode, leaves the checkbox as it is', async () => {
      const { element } = await mount(ListItem, { ...SELECTING, dimmed: true })

      expect(checkboxOf(element).closest('[class*="opacity-70"]')).toBeNull()
    })

    test('dimmed, combines with selected and current', async () => {
      const { element } = await mount(ListItem, { ...SELECTING, dimmed: true, selected: true, current: true })

      expect(element.dataset).toEqual(expect.objectContaining({ dimmed: 'true', selected: 'true', current: 'true' }))
      expect(element.classList).toContain('tw:data-[current=true]:bg-sunk')
      expect(element.getAttribute('aria-current')).toBe('true')
      expect(checkboxOf(element).querySelector('input').checked).toBe(true)
    })

    test('with a marker, draws the square, puts its word before the title for screen readers and bolds the title', async () => {
      const { element } = await mount(ListItem, { ...ROW, values: { marker: 'Unread' } })

      expect(element.firstElementChild.classList).toContain('tw:size-2')
      expect(element.firstElementChild.getAttribute('aria-hidden')).toBe('true')
      expect(titleOf(element).dataset.weight).toBe('semibold')
      expect(titleOf(element).firstElementChild.classList).toContain('tw:sr-only')
      expect(titleOf(element).textContent).toBe(`Unread ${TITLE}`)
    })

    test('out of select mode, has no checkbox, even with a select label', async () => {
      const { element } = await mount(ListItem, SELECTABLE)

      expect(checkboxOf(element)).toBeNull()
    })

    test('in select mode, holds a checkbox named by the select label, its label stretched over the row', async () => {
      const { element } = await mount(ListItem, SELECTING)
      const holder = checkboxOf(element).parentElement

      expect(checkboxOf(element).dataset.labelVisuallyHidden).toBe('true')
      expect(checkboxOf(element).textContent.trim()).toBe(`Select ${TITLE}`)
      expect(checkboxOf(element).querySelector('input').checked).toBe(false)
      expect([...checkboxOf(element).classList]).toEqual(expect.arrayContaining(['tw:after:absolute', 'tw:after:inset-0', 'tw:after:z-20']))
      // not positioned, so the row, which is, holds the stretch
      expect(holder.className).toBe('tw:flex tw:mt-1')
      expect(holder.parentElement.classList).toContain('tw:relative')
    })

    test('in select mode, drops the trailing actions, the menu, the title button and the open panel', async () => {
      const { element } = await mount(ListItem, {
        ...SELECTING,
        values: { ...SELECTING.values, interactive: true, expandable: true, expanded: true },
        slots: { ...ROW.slots, trailingActions: [PAUSE], trailingMenu: MENU, panel: html`<form>Name</form>` }
      })

      expect(iconButtonsOf(element)).toHaveLength(0)
      expect(element.querySelector('[data-controller="yo-common--menu"]')).toBeNull()
      expect(titleButtonOf(element)).toBeNull()
      expect(titleOf(element)).not.toBeNull()
      expect(element.querySelector('form')).toBeNull()
    })

    test('renders a ListItemDescription per description, in order, under the title\'s line', async () => {
      const { element } = await mount(ListItem, {
        ...ROW,
        slots: { ...ROW.slots, descriptions: [{ slots: { icon: { values: { name: 'link' } }, default: 'arxiv.org/abs/2401' } }, 'PDF · 4.8 MB'] }
      })
      const lines = [...element.querySelectorAll('[data-controller="yo-common--list-item-description"]')]

      expect(lines.map(line => line.textContent.trim())).toEqual(['arxiv.org/abs/2401', 'PDF · 4.8 MB'])
      expect(lines[0].previousElementSibling.contains(titleOf(element))).toBe(true)
      expect(lines[1].firstElementChild.children).toHaveLength(0)
    })

    test('places the extra under the lines, in their text column, above the row', async () => {
      const { element } = await mount(ListItem, { ...ROW, slots: { ...ROW.slots, descriptions: ['PDF'], extra: html`<button>Open</button>` } })
      const extra = element.querySelector('button').parentElement

      expect(extra.className).toBe('tw:relative tw:z-10')
      expect(extra.parentElement.classList).toContain('tw:grid-cols-[16px_minmax(0,1fr)]')
      expect(extra.previousElementSibling.children).toHaveLength(0)
    })

    test('places the leading and trailing visuals, muted, around the main column', async () => {
      const { element } = await mount(ListItem, {
        ...ROW,
        slots: { ...ROW.slots, leadingVisual: { values: { name: 'globe' } }, trailingVisual: { values: { name: 'chevron-right' } } }
      })
      const row = titleOf(element).closest('.tw\\:px-8')
      const names = [...row.querySelectorAll(':scope > span > svg')].map(icon => icon.getAttribute('data-yo-common--icon-name-value'))

      expect(names).toEqual(['globe', 'chevron-right'])
      expect(row.firstElementChild.classList).toContain('tw:text-ink-muted')
    })

    test('a thumbnail gives the row a little more room', async () => {
      const { element } = await mount(ListItem, { ...ROW, slots: { ...ROW.slots, thumbnail: html`<img alt="">` } })
      const row = element.querySelector('img').closest('.tw\\:px-8')

      expect(row.className).toBe('tw:relative tw:flex tw:gap-4 tw:px-8 tw:py-5')
      expect(element.querySelector('img').parentElement.className).toBe('tw:w-14 tw:shrink-0')
    })

    test('without a thumbnail, has the usual room', async () => {
      const { element } = await mount(ListItem, ROW)

      expect(titleOf(element).closest('.tw\\:px-8').className).toBe('tw:relative tw:flex tw:gap-3 tw:px-8 tw:py-4')
    })

    test('trailing actions are invisible small icon buttons, described by the title', async () => {
      const { element } = await mount(ListItem, { ...ROW, slots: { ...ROW.slots, trailingActions: [{ ...PAUSE, variant: 'primary', size: 'large' }, CANCEL] } })

      expect(iconButtonsOf(element).map(button => [button.dataset.variant, button.dataset.size])).toEqual([['invisible', 'small'], ['invisible', 'small']])
      expect(iconButtonsOf(element).map(button => button.getAttribute('aria-describedby'))).toEqual(['download-7-title', 'download-7-title'])
    })

    test('places the caller\'s menu, its trigger in the trailing area, after a line when there are actions', async () => {
      const { element } = await mount(ListItem, { ...ROW, slots: { ...ROW.slots, trailingActions: [PAUSE], trailingMenu: MENU } })
      const trailing = trailingOf(element)

      expect(trailing.querySelector('[data-controller="yo-common--menu"] > [popovertarget]')).not.toBeNull()
      expect(trailing.querySelector('span[aria-hidden="true"].tw\\:bg-line')).not.toBeNull()
    })

    test('a menu without actions has no line before it', async () => {
      const { element } = await mount(ListItem, { ...ROW, slots: { ...ROW.slots, trailingMenu: MENU } })

      expect(trailingOf(element).querySelector('.tw\\:bg-line')).toBeNull()
    })

    test('actions without a menu have no line after them', async () => {
      const { element } = await mount(ListItem, { ...ROW, slots: { ...ROW.slots, trailingActions: [PAUSE] } })

      expect(trailingOf(element).querySelector('.tw\\:bg-line')).toBeNull()
    })

    test('interactive, the title is a button stretched over the row', async () => {
      const { element } = await mount(ListItem, { ...ROW, values: { interactive: true } })

      expect(titleButtonOf(element).getAttribute('type')).toBe('button')
      expect(titleButtonOf(element).contains(titleOf(element))).toBe(true)
      expect(titleButtonOf(element).classList).toContain('tw:after:absolute')
      expect(titleButtonOf(element).hasAttribute('aria-expanded')).toBe(false)
    })

    test.each([false, true])('expandable, the title button says whether it is expanded: %s', async (expanded) => {
      const { element } = await mount(ListItem, { ...ROW, values: { interactive: true, expandable: true, expanded } })

      expect(titleButtonOf(element).getAttribute('aria-expanded')).toBe(String(expanded))
    })

    test('expanded with a panel, renders it after the row, across it, and the title button controls it', async () => {
      const { element } = await mount(ListItem, { ...ROW, values: { interactive: true, expandable: true, expanded: true }, slots: { ...ROW.slots, panel: html`<form>Name</form>` } })
      const holder = element.querySelector('form').parentElement

      expect(holder.id).toBe('download-7-panel')
      expect(holder.className).toBe('tw:px-8 tw:pt-2 tw:pb-7')
      expect(holder.previousElementSibling.contains(titleButtonOf(element))).toBe(true)
      expect(holder.parentElement).toBe(element)
      expect(titleButtonOf(element).getAttribute('aria-controls')).toBe('download-7-panel')
    })

    test('the title button\'s stretch stops at the row, so it leaves the panel alone', async () => {
      const { element } = await mount(ListItem, { ...ROW, values: { interactive: true, expandable: true, expanded: true }, slots: { ...ROW.slots, panel: html`<form>Name</form>` } })

      expect(titleButtonOf(element).closest('.tw\\:relative.tw\\:px-8')).not.toBeNull()
      expect(titleButtonOf(element).closest('.tw\\:relative.tw\\:px-8').contains(element.querySelector('form'))).toBe(false)
    })

    test('collapsed with a panel, renders no panel and no aria-controls', async () => {
      const { element } = await mount(ListItem, { ...ROW, values: { interactive: true, expandable: true }, slots: { ...ROW.slots, panel: html`<form>Name</form>` } })

      expect(element.querySelector('form')).toBeNull()
      expect(element.querySelector('#download-7-panel')).toBeNull()
      expect(titleButtonOf(element).hasAttribute('aria-controls')).toBe(false)
    })

    test('expanded without a panel, has no aria-controls', async () => {
      const { element } = await mount(ListItem, { ...ROW, values: { interactive: true, expandable: true, expanded: true } })

      expect(element.querySelector('#download-7-panel')).toBeNull()
      expect(titleButtonOf(element).hasAttribute('aria-controls')).toBe(false)
    })

    test('not interactive, the title is no button', async () => {
      const { element } = await mount(ListItem, ROW)

      expect(titleButtonOf(element)).toBeNull()
    })
  })

  describe('#requestSelect', () => {
    test('a change of the checkbox reports select with the new state to the caller', async () => {
      const element = await mountView({ selecting: true })

      checkboxOf(element).querySelector('input').click()

      expect(reported).toEqual([['select', true]])
    })

    test('a click on the checkbox\'s label, which covers the row, ticks it too', async () => {
      const element = await mountView({ selecting: true })

      checkboxOf(element).click()

      expect(reported).toEqual([['select', true]])
    })
  })

  describe('#requestOpen', () => {
    test('pressing the title button reports open to the caller', async () => {
      const element = await mountView()

      titleButtonOf(element).click()

      expect(reported).toEqual([['open']])
    })

    test('pressing a trailing button opens nothing', async () => {
      const element = await mountView()

      iconButtonsOf(element)[0].click()

      expect(reported).toEqual([])
    })

    test('a click on the cut title\'s tooltip opens nothing', async () => {
      const element = await mountView()
      await measureTitle(element, { content: 78, room: 52 })

      element.querySelector('#download-7-title-tooltip-bubble').click()

      expect(reported).toEqual([])
    })
  })

  describe('.render with a cut title', () => {
    test('interactive, the tooltip opens on keyboard focus of the title button, which points no ARIA at it', async () => {
      // jsdom has no popover API: the browser's part is stood in for
      window.HTMLElement.prototype.showPopover = function () { this.dataset.open = 'true' }
      window.HTMLElement.prototype.hidePopover = function () { delete this.dataset.open }
      const element = await mountView()
      await measureTitle(element, { content: 78, room: 52 })

      titleButtonOf(element).focus()

      expect(titleOf(element).contains(tooltipOf(element))).toBe(true)
      expect(element.querySelector('#download-7-title-tooltip-bubble').dataset.open).toBe('true')
      expect(titleButtonOf(element).hasAttribute('aria-describedby')).toBe(false)
      expect(titleButtonOf(element).hasAttribute('aria-labelledby')).toBe(false)
      // closes it, so its document listener for Escape doesn't outlive the test
      titleButtonOf(element).blur()
    })
  })
})
