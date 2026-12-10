/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import { TimelineItemComponent } from '../../../../src/lib/ui_framework/components/timeline_item_component.js'
import { BaseComponent } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { mount } from '../../../support/components.js'
import * as Components from '../../../../src/app/components/index.js'

const DATETIME = '2026-12-09T09:32'
const TITLE = 'Couldn’t send “Board minutes, October”'
const DESCRIPTION = 'It is 64 MB, more than the 50 MB this website’s downloads may be.'
const MARK_AS_READ = { values: { label: 'Mark as read' }, slots: { icon: { values: { name: 'check' } } } }
const MORE = {
  slots: {
    iconButton: { values: { label: 'More actions' }, slots: { icon: { values: { name: 'more' } } } },
    groups: [{ slots: { items: [{ slots: { default: 'Remove' } }] } }]
  }
}

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

const entryWith = ({ values = {}, slots = {}, ...options } = {}) => ({
  id: 'notice-7',
  values: { datetime: DATETIME, ...values },
  slots: { time: '09:32', icon: { values: { name: 'x' } }, default: TITLE, ...slots },
  ...options
})

const timeOf = element => element.querySelector('time')
const squareOf = element => element.querySelector('time + span')
const titleOf = element => element.querySelector('#notice-7-title')
const titleButtonOf = element => element.querySelector('button:has(#notice-7-title)')
const trailingOf = element => titleOf(element).closest('div.tw\\:flex').querySelector('div.tw\\:shrink-0')
const iconButtonsOf = element => [...element.querySelectorAll('[data-controller~="yo-ui--icon-button"]')]

// The view the entries sit in, as the Notices section is: it records the entries' open.
const reported = []
class Notices extends BaseComponent {
  static {
    this.identifier = 'yo-test--notices'
  }

  static template () {
    return Components.Ui.Timeline.render({
      slots: {
        groups: [{
          slots: {
            heading: 'Today',
            items: [entryWith({ values: { interactive: true }, slots: { trailingActions: [MARK_AS_READ] }, actions: { open: this.boundMethodToChildComponent('show') } })]
          }
        }]
      }
    })
  }

  show () {
    reported.push('open')
  }
}

const views = []
const mountView = async () => {
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, { ...Components, Test: { Notices } })
  render(Notices.render(), container)
  await application.start()
  return container
}

afterEach(() => {
  reported.splice(0)
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
})

describe('TimelineItem', () => {
  beforeAll(() => register(new Application(), Components))

  describe('constructor', () => {
    test('refuses any tag but li', () => {
      const error = errorFrom(() => TimelineItemComponent.render(entryWith({ tag: 'div' })))

      expect(error).toBeInstanceOf(ArgumentError)
    })

    test('refuses an entry without a datetime', () => {
      const error = errorFrom(() => TimelineItemComponent.render(entryWith({ values: { datetime: '' } })))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--timeline-item')
    })

    test('refuses an unread entry without the word screen readers hear', () => {
      const error = errorFrom(() => TimelineItemComponent.render(entryWith({ unread: true })))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-ui--timeline-item')
    })

    test.each([['time'], ['icon'], ['default']])('refuses an entry without its %s', (slot) => {
      const options = entryWith()
      delete options.slots[slot]

      expect(errorFrom(() => TimelineItemComponent.render(options))).toBeInstanceOf(ArgumentError)
    })
  })

  describe('.render', () => {
    test('renders an li on the rail: the time on the first line, then the square beside the title', async () => {
      const { element } = await mount(TimelineItemComponent, entryWith())

      expect(element.localName).toBe('li')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:grid', 'tw:grid-cols-[20px_minmax(0,1fr)]', 'tw:before:bg-line']))
      expect(element.firstElementChild).toBe(timeOf(element))
      expect([...timeOf(element).classList]).toEqual(expect.arrayContaining(['tw:col-start-2', 'tw:row-start-1']))
      expect([...squareOf(element).classList]).toEqual(expect.arrayContaining(['tw:col-start-1', 'tw:row-start-2']))
      expect(titleOf(element).closest('.tw\\:row-start-2')).not.toBeNull()
    })

    test('the time is a <time> with the datetime, its text 11px, muted and in tabular figures', async () => {
      const { element } = await mount(TimelineItemComponent, entryWith())
      const text = timeOf(element).firstElementChild

      expect(timeOf(element).getAttribute('datetime')).toBe(DATETIME)
      expect(timeOf(element).textContent.trim()).toBe('09:32')
      expect(text.dataset.size).toBe('xsmall')
      expect(text.dataset.tone).toBe('muted')
      expect(text.dataset.tabular).toBe('true')
    })

    test('the square holds the small icon, hidden from screen readers', async () => {
      const { element } = await mount(TimelineItemComponent, entryWith())
      const icon = squareOf(element).querySelector('svg')

      expect(squareOf(element).getAttribute('aria-hidden')).toBe('true')
      expect(icon.dataset.size).toBe('small')
    })

    test.each(['neutral', 'success', 'attention', 'danger'])('the %s tone is written for the square to take', async (tone) => {
      const { element } = await mount(TimelineItemComponent, entryWith({ tone }))

      expect(element.dataset.tone).toBe(tone)
      expect(squareOf(element).classList).toContain(`tw:group-data-[tone=${tone}]/entry:text-${tone === 'neutral' ? 'ink-muted' : tone}`)
    })

    test('read: the title is 13px, medium and muted, with no word before it', async () => {
      const { element } = await mount(TimelineItemComponent, entryWith())

      expect(element.dataset.unread).toBe('false')
      expect(titleOf(element).dataset.size).toBe('mediumSmall')
      expect(titleOf(element).dataset.weight).toBe('medium')
      expect(titleOf(element).dataset.tone).toBe('muted')
      expect(titleOf(element).textContent).toBe(TITLE)
    })

    test('unread: the square fills, and the title is semibold in ink after the word for screen readers', async () => {
      const { element } = await mount(TimelineItemComponent, entryWith({ unread: true, values: { unreadLabel: 'Unread' } }))
      const word = titleOf(element).querySelector('.tw\\:sr-only')

      expect(element.dataset.unread).toBe('true')
      expect(squareOf(element).classList).toContain('tw:group-data-[unread=true]/entry:bg-current')
      expect(titleOf(element).dataset.weight).toBe('semibold')
      expect(titleOf(element).dataset.tone).toBe('default')
      expect(word.textContent).toBe('Unread ')
      expect(titleOf(element).textContent).toBe(`Unread ${TITLE}`)
    })

    test('current: the sunk fill and aria-current', async () => {
      const { element } = await mount(TimelineItemComponent, entryWith({ current: true }))

      expect(element.getAttribute('aria-current')).toBe('true')
      expect(element.classList).toContain('tw:data-[current=true]:bg-sunk')
    })

    test('not current: no aria-current', async () => {
      const { element } = await mount(TimelineItemComponent, entryWith())

      expect(element.hasAttribute('aria-current')).toBe(false)
    })

    test('the description is a small muted paragraph under the title', async () => {
      const { element } = await mount(TimelineItemComponent, entryWith({ slots: { description: DESCRIPTION } }))
      const paragraph = element.querySelector('p')

      expect(paragraph.textContent).toBe(DESCRIPTION)
      expect(paragraph.dataset.size).toBe('small')
      expect(paragraph.dataset.tone).toBe('muted')
    })

    test('with no description or extra, nothing under the title', async () => {
      const { element } = await mount(TimelineItemComponent, entryWith())

      expect(element.querySelector('p')).toBeNull()
      expect(titleOf(element).closest('.tw\\:row-start-2').children).toHaveLength(1)
    })

    test('the extra sits under the description, above the title button', async () => {
      const { element } = await mount(TimelineItemComponent, entryWith({
        values: { interactive: true },
        slots: { description: DESCRIPTION, extra: Components.Ui.Button.render({ slots: { default: 'Open the download' } }) }
      }))
      const extra = element.querySelector('[data-controller~="yo-ui--button"]').parentElement

      expect(extra.previousElementSibling.localName).toBe('p')
      expect([...extra.classList]).toEqual(expect.arrayContaining(['tw:relative', 'tw:z-10']))
    })

    test('not interactive: the title is no button', async () => {
      const { element } = await mount(TimelineItemComponent, entryWith())

      expect(titleButtonOf(element)).toBeNull()
    })

    test('interactive: the title is a button stretched over the entry', async () => {
      const { element } = await mount(TimelineItemComponent, entryWith({ values: { interactive: true } }))

      expect(titleButtonOf(element).getAttribute('type')).toBe('button')
      expect(titleButtonOf(element).classList).toContain('tw:after:inset-0')
    })

    test('the trailing actions are small and invisible, described by the title, before the menu, shown on hover and focus', async () => {
      const { element } = await mount(TimelineItemComponent, entryWith({ slots: { trailingActions: [MARK_AS_READ], trailingMenu: MORE } }))
      const [markAsRead] = iconButtonsOf(element)

      expect(markAsRead.dataset.variant).toBe('invisible')
      expect(markAsRead.dataset.size).toBe('small')
      expect(markAsRead.getAttribute('aria-describedby')).toContain('notice-7-title')
      expect(trailingOf(element).lastElementChild.dataset.controller).toContain('yo-ui--menu')
      expect([...trailingOf(element).classList]).toEqual(expect.arrayContaining([
        'tw:opacity-0', 'tw:group-hover/entry:opacity-100', 'tw:group-focus-within/entry:opacity-100', 'tw:group-data-[current=true]/entry:opacity-100'
      ]))
    })

    test('with no trailing actions or menu, nothing beside the title', async () => {
      const { element } = await mount(TimelineItemComponent, entryWith())

      expect(titleOf(element).closest('div.tw\\:flex').children).toHaveLength(1)
    })
  })

  describe('#requestOpen', () => {
    test('pressing the title button reports open to the caller', async () => {
      const container = await mountView()

      titleButtonOf(container).click()

      expect(reported).toEqual(['open'])
    })

    test('pressing a trailing button opens nothing', async () => {
      const container = await mountView()

      iconButtonsOf(container)[0].click()

      expect(reported).toEqual([])
    })
  })
})
