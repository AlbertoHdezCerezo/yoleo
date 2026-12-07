/**
 * @jest-environment jsdom
 */
import { Application } from '@hotwired/stimulus'
import { render } from 'lit-html'
import NoticeRow from '../../../src/components/notices/notice_row.js'
import { BaseComponent } from '../../../src/lib/ui_framework/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { register } from '../../../src/lib/ui_framework/registry.js'
import { FakeResizeObserver } from '../../support/resize_observer.js'
import * as Components from '../../../src/components/index.js'

const KINDS = ['onYourRemarkable', 'failed', 'downloadsWaiting', 'connection', 'nearing50Days', 'accessWithdrawn']
const TITLE = 'Couldn’t send “Quarterly letter, Q3”'

const errorFrom = (call) => {
  try {
    call()
  } catch (error) {
    return error
  }
}

// The view the rows sit in, as the Notices list is: it records what its rows report.
const reported = []
/** @type {(view: BaseComponent) => object} the notice the view shows, given its bound methods */
let noticeFor
class Notices extends BaseComponent {
  static {
    this.identifier = 'yo-test--notices'
  }

  static template () {
    return Components.Common.List.render({ aria: { label: 'Notices' }, slots: { items: [noticeFor(this)] } })
  }

  follow () { reported.push('follow') }
  markAsRead () { reported.push('markAsRead') }
  toggleSelection (event) { reported.push(['select', event.detail.selected]) }
  showDetails () { reported.push('open') }
}

/**
 * A notice's options as a view passes them, with what the example changes.
 *
 * @param {BaseComponent} view the render arguments of the view, for its bound methods
 * @param {object} [changes]
 * @returns {object} NoticeRow#itemWith's options
 */
const noticeOf = (view, changes = {}) => ({
  id: 'notice-7',
  title: TITLE,
  word: 'Failed',
  time: 'Today, 10:48',
  sentence: 'The website refused access (403).',
  selectLabel: `Select ${TITLE}`,
  follow: { label: 'Open the download', press: view.boundMethodToChildComponent('follow') },
  menu: { label: 'More actions', groups: [{ slots: { items: [{ slots: { default: 'Open the download' } }] } }, { slots: { items: [{ variant: 'danger', slots: { default: 'Remove' } }] } }] },
  select: view.boundMethodToChildComponent('toggleSelection'),
  open: view.boundMethodToChildComponent('showDetails'),
  ...changes
})

/** Mark as read, as a view passes it. */
const markAsReadOf = view => ({ markAsRead: { label: 'Mark as read', press: view.boundMethodToChildComponent('markAsRead') } })

/** @type {{ application: Application, container: HTMLElement }[]} */
const views = []

/**
 * Mounts the Notices view with one row of that kind.
 *
 * @param {string} kind
 * @param {(view: BaseComponent) => object} changes what the example changes, given the view
 * @returns {Promise<Element>} the row
 */
const mountRow = async (kind, changes = () => ({})) => {
  noticeFor = view => NoticeRow.forNotice(kind).itemWith(noticeOf(view, changes(view)))
  const container = document.createElement('div')
  document.body.append(container)
  const application = new Application(container)
  views.push({ application, container })
  register(application, Components)
  application.register(Notices.identifier, Notices)
  render(Notices.render(), container)
  await application.start()
  return container.querySelector('[data-controller="yo-common--list-item"]')
}

const unread = view => ({ unread: 'Unread', actions: markAsReadOf(view) })

const titleOf = row => row.querySelector('#notice-7-title')
const linesOf = row => [...row.querySelectorAll('[data-controller="yo-common--list-item-description"]')]
const iconNameOf = element => element.querySelector('svg')?.getAttribute('data-yo-common--icon-name-value') ?? null
const followOf = row => row.querySelector('[data-controller="yo-common--button"]')
const iconButtonsOf = row => [...row.querySelectorAll('[data-controller="yo-common--icon-button"]')]
const moreOf = row => row.querySelector('[data-controller="yo-common--menu"] > [popovertarget]')
// an IconButton is named by its label tooltip
const nameOf = button => document.getElementById(button.getAttribute('aria-labelledby')).textContent.trim()
const menuItemsOf = row => [...row.querySelectorAll('[data-controller="yo-common--menu-item"]')]

afterEach(() => {
  views.splice(0).forEach(({ application, container }) => {
    application.stop()
    container.remove()
  })
  reported.length = 0
})

describe('NoticeRow', () => {
  beforeAll(() => {
    window.ResizeObserver = FakeResizeObserver
  })

  describe('.forNotice', () => {
    test.each(KINDS)('gives a row for a notice of kind %s', kind => {
      expect(NoticeRow.forNotice(kind)).toBeInstanceOf(NoticeRow)
    })

    // gone is a document's state, and toString is not a kind of its own
    test.each(['gone', 'reading', 'toString'])('raises an ArgumentError for %s', kind => {
      const error = errorFrom(() => NoticeRow.forNotice(kind))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.kind).toBe(kind)
    })
  })

  describe('#itemWith', () => {
    test('draws the title, the kind and time in the kind\'s tone, then the sentence, which wraps', async () => {
      const row = await mountRow('failed')
      const [kindLine, sentence] = linesOf(row)

      expect(titleOf(row).textContent.trim()).toBe(TITLE)
      expect(kindLine.dataset.tone).toBe('danger')
      expect(iconNameOf(kindLine)).toBe('no-access')
      expect(kindLine.textContent.replace(/\s+/g, ' ').trim()).toBe('Failed · Today, 10:48')
      expect(sentence.dataset.wrap).toBe('true')
      expect(iconNameOf(sentence)).toBeNull()
      expect(sentence.textContent.trim()).toBe('The website refused access (403).')
    })

    test.each([
      ['onYourRemarkable', 'success'],
      ['failed', 'danger'],
      ['downloadsWaiting', 'attention'],
      ['connection', 'attention'],
      ['nearing50Days', 'attention'],
      ['accessWithdrawn', 'danger']
    ])('draws the %s kind\'s line in the %s tone', async (kind, tone) => {
      const row = await mountRow(kind)

      expect(linesOf(row)[0].dataset.tone).toBe(tone)
    })

    test.each([
      ['onYourRemarkable', 'file'],
      ['failed', 'list'],
      ['downloadsWaiting', 'play'],
      ['connection', null],
      ['nearing50Days', 'file'],
      ['accessWithdrawn', null]
    ])('draws the %s follow-up as a small Button with the icon %s, described by the title', async (kind, iconName) => {
      const row = await mountRow(kind)

      expect(followOf(row).textContent.trim()).toBe('Open the download')
      expect(followOf(row).dataset).toEqual(expect.objectContaining({ variant: 'default', size: 'small' }))
      expect(iconNameOf(followOf(row))).toBe(iconName)
      expect(followOf(row).getAttribute('aria-describedby')).toBe('notice-7-title')
    })

    test('the follow-up\'s press runs the caller\'s method', async () => {
      const row = await mountRow('failed')

      followOf(row).click()

      expect(reported).toEqual(['follow'])
    })

    test('an unread notice is white and bold, has the square and its word, and offers Mark as read', async () => {
      const row = await mountRow('failed', unread)
      const [markAsRead] = iconButtonsOf(row)

      expect(row.dataset.prominent).toBe('true')
      expect(titleOf(row).dataset.weight).toBe('semibold')
      expect(row.querySelector(':scope > .tw\\:size-2')).not.toBeNull()
      expect(titleOf(row).textContent.replace(/\s+/g, ' ').trim()).toBe(`Unread ${TITLE}`)
      expect(nameOf(markAsRead)).toBe('Mark as read')
      expect(iconNameOf(markAsRead)).toBe('check')
      expect(markAsRead.getAttribute('aria-describedby')).toBe('notice-7-title')
    })

    test('Mark as read runs the caller\'s method', async () => {
      const row = await mountRow('failed', unread)

      iconButtonsOf(row)[0].click()

      expect(reported).toEqual(['markAsRead'])
    })

    test('a read notice is plain, with no square, no word and only More', async () => {
      const row = await mountRow('failed')

      expect(row.dataset.prominent).toBe('false')
      expect(titleOf(row).dataset.weight).toBe('normal')
      expect(row.querySelector(':scope > .tw\\:size-2')).toBeNull()
      expect(titleOf(row).textContent.trim()).toBe(TITLE)
      expect(iconButtonsOf(row)).toEqual([moreOf(row)])
    })

    test('draws More, named by the menu\'s label and described by the title, with the caller\'s groups', async () => {
      const row = await mountRow('failed')

      expect(nameOf(moreOf(row))).toBe('More actions')
      expect(iconNameOf(moreOf(row))).toBe('more')
      expect(moreOf(row).getAttribute('aria-describedby')).toBe('notice-7-title')
      expect(menuItemsOf(row).map(item => item.textContent.trim())).toEqual(['Open the download', 'Remove'])
      expect(row.querySelector('[data-controller="yo-common--menu"]').getAttribute('data-yo-common--menu-align-value')).toBe('end')
    })

    test('passes selected, with the checkbox named by the select label, and current', async () => {
      const row = await mountRow('failed', () => ({ selected: true, current: true }))
      const checkbox = row.querySelector('[data-controller="yo-common--checkbox"]')

      expect(row.dataset).toEqual(expect.objectContaining({ selected: 'true', current: 'true' }))
      expect(row.getAttribute('aria-current')).toBe('true')
      expect(checkbox.textContent.trim()).toBe(`Select ${TITLE}`)
      expect(checkbox.querySelector('input').checked).toBe(true)
    })

    test('is neither selected nor current by default', async () => {
      const row = await mountRow('failed')

      expect(row.dataset).toEqual(expect.objectContaining({ selected: 'false', current: 'false' }))
    })

    test('the checkbox runs the caller\'s select, and the title its open', async () => {
      const row = await mountRow('failed')
      const input = row.querySelector('[data-controller="yo-common--checkbox"] input')

      input.click()
      titleOf(row).closest('button').click()

      expect(reported).toEqual([['select', true], 'open'])
    })

    describe('rules', () => {
      // the render arguments a view's template has, for its bound methods
      const view = { boundMethodToChildComponent: method => ({ identifier: Notices.identifier, method }) }

      test('raises an ArgumentError for an unread notice without Mark as read', () => {
        const error = errorFrom(() => NoticeRow.forNotice('failed').itemWith(noticeOf(view, { unread: 'Unread' })))

        expect(error).toBeInstanceOf(ArgumentError)
        expect(error.rule).toBe('markAsReadIsGivenWhenUnread')
      })

      test('raises an ArgumentError for a read notice with Mark as read', () => {
        const error = errorFrom(() => NoticeRow.forNotice('failed').itemWith(noticeOf(view, { actions: markAsReadOf(view) })))

        expect(error).toBeInstanceOf(ArgumentError)
        expect(error.rule).toBe('markAsReadIsOnlyForAnUnreadNotice')
      })
    })
  })
})
