/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import NoticeEntry from '../../../../src/app/components/notices/notice_entry.js'
import { BaseComponent } from '../../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { register } from '../../../../src/lib/ui_framework/registry.js'
import { FakeResizeObserver } from '../../../support/resize_observer.js'
import * as Components from '../../../../src/app/components/index.js'

const KINDS = ['onYourRemarkable', 'failed', 'downloadsWaiting', 'connection', 'nearing50Days', 'accessWithdrawn']
const TITLE = 'Couldn’t send “Quarterly letter, Q3”'

const errorFrom = (call) => {
  try {
    call()
  } catch (error) {
    return error
  }
}

// The view the entries sit in, as the Notices timeline is: it records what its entries report.
const reported = []
/** @type {(view: BaseComponent) => object} the notice the view shows, given its bound methods */
let noticeFor
class Notices extends BaseComponent {
  static {
    this.identifier = 'yo-test--notices'
  }

  static template () {
    return Components.Ui.Timeline.render({ aria: { label: 'Notices' }, slots: { groups: [{ slots: { heading: 'Today', items: [noticeFor(this)] } }] } })
  }

  follow () { reported.push('follow') }
  markAsRead () { reported.push('markAsRead') }
  showDetails () { reported.push('open') }
}

/**
 * A notice's options as a view passes them, with what the example changes.
 *
 * @param {BaseComponent} view the render arguments of the view, for its bound methods
 * @param {object} [changes]
 * @returns {object} NoticeEntry#itemWith's options
 */
const noticeOf = (view, changes = {}) => ({
  id: 'notice-7',
  datetime: '2026-12-08T10:48:00Z',
  time: '10:48',
  title: TITLE,
  sentence: 'The website refused access (403).',
  follow: { label: 'Open the download', press: view.boundMethodToChildComponent('follow') },
  menu: { label: 'More actions', groups: [{ slots: { items: [{ slots: { default: 'Open the download' } }] } }, { slots: { items: [{ variant: 'danger', slots: { default: 'Remove' } }] } }] },
  open: view.boundMethodToChildComponent('showDetails'),
  ...changes
})

/** Mark as read, as a view passes it. */
const markAsReadOf = view => ({ markAsRead: { label: 'Mark as read', press: view.boundMethodToChildComponent('markAsRead') } })

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []

/**
 * Mounts a view with one entry of that kind.
 *
 * @param {string} kind
 * @param {(view: BaseComponent) => object} changes what the example changes, given the view
 * @returns {Promise<Element>} the entry
 */
const mountEntry = async (kind, changes = () => ({})) => {
  noticeFor = view => NoticeEntry.forNotice(kind).itemWith(noticeOf(view, changes(view)))
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Notices.identifier, Notices)
  render(Notices.render(), container)
  await application.start()
  return container.querySelector('[data-controller="yo-ui--timeline-item"]')
}

const unread = view => ({ unread: 'Unread', actions: markAsReadOf(view) })

const titleOf = entry => entry.querySelector('#notice-7-title')
const squareOf = entry => entry.querySelector('time + span')
const iconNameOf = element => element.querySelector('svg')?.getAttribute('data-yo-ui--icon-name-value') ?? null
const followOf = entry => entry.querySelector('[data-controller="yo-ui--button"]')
const iconButtonsOf = entry => [...entry.querySelectorAll('[data-controller="yo-ui--icon-button"]')]
const moreOf = entry => entry.querySelector('[data-controller="yo-ui--menu"] > [popovertarget]')
// an IconButton is named by its label tooltip
const nameOf = button => document.getElementById(button.getAttribute('aria-labelledby')).textContent.trim()
const menuItemsOf = entry => [...entry.querySelectorAll('[data-controller="yo-ui--menu-item"]')]

afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  reported.length = 0
})

describe('NoticeEntry', () => {
  beforeAll(() => {
    window.ResizeObserver = FakeResizeObserver
  })

  describe('.forNotice', () => {
    test.each(KINDS)('gives an entry for a notice of kind %s', kind => {
      expect(NoticeEntry.forNotice(kind)).toBeInstanceOf(NoticeEntry)
    })

    // gone is a document's state, and toString is not a kind of its own
    test.each(['gone', 'reading', 'toString'])('raises an ArgumentError for %s', kind => {
      const error = errorFrom(() => NoticeEntry.forNotice(kind))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.kind).toBe(kind)
    })
  })

  describe('#itemWith', () => {
    test('draws the time above the title, then the sentence', async () => {
      const entry = await mountEntry('failed')

      expect(entry.querySelector('time').getAttribute('datetime')).toBe('2026-12-08T10:48:00Z')
      expect(entry.querySelector('time').textContent.trim()).toBe('10:48')
      expect(titleOf(entry).textContent.trim()).toBe(TITLE)
      expect(entry.querySelector('p').textContent.trim()).toBe('The website refused access (403).')
    })

    test.each([
      ['onYourRemarkable', 'success', 'tablet'],
      ['failed', 'danger', 'x'],
      ['downloadsWaiting', 'attention', 'pause'],
      ['connection', 'attention', 'cloud-off'],
      ['nearing50Days', 'attention', 'hourglass'],
      ['accessWithdrawn', 'danger', 'no-access']
    ])('draws the %s kind on the rail in the %s tone with the %s icon, as StateLabel says', async (kind, tone, iconName) => {
      const entry = await mountEntry(kind)

      expect(entry.dataset.tone).toBe(tone)
      expect(iconNameOf(squareOf(entry))).toBe(iconName)
    })

    test('draws the follow-up as an invisible small Button with an arrow, in line with the title, described by it', async () => {
      const entry = await mountEntry('failed')

      expect(followOf(entry).textContent.trim()).toBe('Open the download')
      expect(followOf(entry).dataset).toEqual(expect.objectContaining({ variant: 'invisible', size: 'small' }))
      expect(followOf(entry).classList).toContain('tw:-ml-2.5')
      expect(iconNameOf(followOf(entry))).toBe('arrow-right')
      expect(followOf(entry).getAttribute('aria-describedby')).toBe('notice-7-title')
    })

    test('a loading follow-up shows it is busy, with the words screen readers hear, and its press does nothing', async () => {
      const entry = await mountEntry('connection', view => ({
        follow: { label: 'Check the connection', press: view.boundMethodToChildComponent('follow'), loading: true, loadingAnnouncement: 'Checking the connection' }
      }))

      followOf(entry).click()

      expect(followOf(entry).dataset.loading).toBe('true')
      expect(followOf(entry).getAttribute('aria-disabled')).toBe('true')
      expect(followOf(entry).querySelector('[aria-live]').textContent).not.toBe('')
      expect(reported).toEqual([])
    })

    test('the follow-up\'s press runs the caller\'s method', async () => {
      const entry = await mountEntry('failed')

      followOf(entry).click()

      expect(reported).toEqual(['follow'])
    })

    test('an unread notice fills its square, is bold after its word, and offers Mark as read', async () => {
      const entry = await mountEntry('failed', unread)
      const [markAsRead] = iconButtonsOf(entry)

      expect(entry.dataset.unread).toBe('true')
      expect(titleOf(entry).dataset.weight).toBe('semibold')
      expect(titleOf(entry).textContent.replace(/\s+/g, ' ').trim()).toBe(`Unread ${TITLE}`)
      expect(nameOf(markAsRead)).toBe('Mark as read')
      expect(iconNameOf(markAsRead)).toBe('check')
      expect(markAsRead.getAttribute('aria-describedby')).toBe('notice-7-title')
    })

    test('Mark as read runs the caller\'s method', async () => {
      const entry = await mountEntry('failed', unread)

      iconButtonsOf(entry)[0].click()

      expect(reported).toEqual(['markAsRead'])
    })

    test('a read notice tints its square, has no word and only More', async () => {
      const entry = await mountEntry('failed')

      expect(entry.dataset.unread).toBe('false')
      expect(titleOf(entry).dataset.weight).toBe('medium')
      expect(titleOf(entry).textContent.trim()).toBe(TITLE)
      expect(iconButtonsOf(entry)).toEqual([moreOf(entry)])
    })

    test('draws More, named by the menu\'s label and described by the title, with the caller\'s groups', async () => {
      const entry = await mountEntry('failed')

      expect(nameOf(moreOf(entry))).toBe('More actions')
      expect(iconNameOf(moreOf(entry))).toBe('more')
      expect(moreOf(entry).getAttribute('aria-describedby')).toBe('notice-7-title')
      expect(menuItemsOf(entry).map(item => item.textContent.trim())).toEqual(['Open the download', 'Remove'])
      expect(entry.querySelector('[data-controller="yo-ui--menu"]').getAttribute('data-yo-ui--menu-align-value')).toBe('end')
    })

    test('passes current to the entry', async () => {
      const entry = await mountEntry('failed', () => ({ current: true }))

      expect(entry.dataset.current).toBe('true')
      expect(entry.getAttribute('aria-current')).toBe('true')
    })

    test('is not current by default', async () => {
      const entry = await mountEntry('failed')

      expect(entry.dataset.current).toBe('false')
    })

    test('has no checkbox: notices are not selected for a batch', async () => {
      const entry = await mountEntry('failed', unread)

      expect(entry.querySelector('[data-controller="yo-ui--checkbox"]')).toBeNull()
    })

    test('the title runs the caller\'s open', async () => {
      const entry = await mountEntry('failed')

      titleOf(entry).closest('button').click()

      expect(reported).toEqual(['open'])
    })

    describe('rules', () => {
      // the render arguments a view's template has, for its bound methods
      const view = { boundMethodToChildComponent: method => ({ identifier: Notices.identifier, method }) }

      test('raises an ArgumentError for an unread notice without Mark as read', () => {
        const error = errorFrom(() => NoticeEntry.forNotice('failed').itemWith(noticeOf(view, { unread: 'Unread' })))

        expect(error).toBeInstanceOf(ArgumentError)
        expect(error.rule).toBe('markAsReadIsGivenWhenUnread')
      })

      test('raises an ArgumentError for a read notice with Mark as read', () => {
        const error = errorFrom(() => NoticeEntry.forNotice('failed').itemWith(noticeOf(view, { actions: markAsReadOf(view) })))

        expect(error).toBeInstanceOf(ArgumentError)
        expect(error.rule).toBe('markAsReadIsOnlyForAnUnreadNotice')
      })
    })
  })
})
