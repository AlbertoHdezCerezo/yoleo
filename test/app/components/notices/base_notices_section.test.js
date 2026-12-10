/**
 * @jest-environment jsdom
 */
import { jest } from '@jest/globals'
import { ConnectivityCheckManager } from '../../../../src/app/managers/cloud/connectivity_check_manager.js'
import * as NoticesManagers from '../../../../src/app/managers/notices/index.js'
import { BaseApi } from '../../../../src/lib/remarkable_cloud/base_api/base_api.js'
import { TimeFormat } from '../../../../src/lib/utils/time_format.js'
import { Notice } from '../../../../src/app/models/notice.js'
import {
  KINDS, SECTIONS, UNREAD_KINDS, allInside, dayHeadingsOf, detailOf, entriesOf, entryIdsOf, entryOf, headerOf, headingOf,
  inside, mountSection, newNotice, openNotice, pickFilter, quietErrors, search, settle, storedIds, storedReadOf, timelineOf,
  titleButtonOf, toastOf, unreadIdsOf
} from '../../../support/notices_section.js'

// What every surface's Notices section shares, tried on the popup's; what each surface draws its own way is in its
// section's spec, under test/app/components/surfaces/.
describe('BaseNoticesSection', () => {
  describe('#connect', () => {
    test('lists the notices through Notices.List, showing the busy timeline, with no entries, until they come', async () => {
      jest.spyOn(NoticesManagers.List, 'call').mockReturnValue(new Promise(() => {}))
      const { element } = await mountSection()

      expect(NoticesManagers.List.call).toHaveBeenCalledTimes(1)
      expect(element.querySelector('ol[aria-busy="true"]')).not.toBeNull()
      expect(entriesOf(element)).toEqual([])
    })

    test('draws one entry per notice on the timeline, newest first, the unread ones with their word, none with a checkbox', async () => {
      const { element, idsOf } = await mountSection()

      expect(entryIdsOf(element)).toEqual(idsOf(KINDS))
      expect(unreadIdsOf(element)).toEqual(idsOf(UNREAD_KINDS))
      expect(entriesOf(element).filter(entry => entry.getAttribute('data-yo-ui--timeline-item-unread-label-value'))).toHaveLength(UNREAD_KINDS.length)
      expect(element.querySelector('input[type="checkbox"]')).toBeNull()
      expect(inside(element, 'ui--list-count-bar')).not.toBeNull()
    })

    test('groups the entries by the day they happened, newest day first, each headed by its day', async () => {
      const { element, noticeOf } = await mountSection()
      const days = [...timelineOf(element).children]

      expect(days.map(day => day.querySelectorAll('li[data-notice-id]').length)).toEqual([3, 2, 1])
      expect(dayHeadingsOf(element)).toEqual(['failed', 'connection', 'accessWithdrawn'].map(kind => new TimeFormat().day(noticeOf(kind).at)))
    })

    test('shows the danger Blankslate when Notices.List fails, and its button lists them again', async () => {
      quietErrors()
      jest.spyOn(NoticesManagers.List, 'call').mockRejectedValueOnce(new Error('a bug'))
      const { element, idsOf } = await mountSection()
      const blankslate = inside(element, 'ui--blankslate')

      expect(blankslate.dataset.variant).toBe('danger')
      expect(timelineOf(element)).toBeNull()

      inside(blankslate, 'ui--button').click()
      await settle()

      expect(NoticesManagers.List.call).toHaveBeenCalledTimes(2)
      expect(entryIdsOf(element)).toEqual(idsOf(KINDS))
    })

    test('shows the empty Blankslate when there are no notices, with no search and no list', async () => {
      const { element } = await mountSection({ seed: fixtures => { fixtures.notices = [] } })

      expect(inside(element, 'ui--blankslate').dataset.variant).toBe('default')
      expect(inside(element, 'ui--search-filter-bar')).toBeNull()
      expect(timelineOf(element)).toBeNull()
    })

    test('shows the Banner only while the cloud is not connected', async () => {
      const connected = await mountSection()
      const notConnected = await mountSection({ values: { cloudState: 'notConnected' } })

      expect(inside(connected.element, 'ui--banner')).toBeNull()
      expect(inside(notConnected.element, 'ui--banner').dataset.variant).toBe('attention')
    })
  })

  describe('#disconnect', () => {
    test('stops following the notices the background records', async () => {
      const { element, context, valueOf } = await mountSection()
      const before = valueOf('notices')
      element.remove()
      await settle()

      context.publish(new Notice.Events.NoticeCreated(newNotice(), { sender: 'background' }))
      await settle()

      expect(valueOf('notices')).toBe(before)
    })
  })

  describe('following NoticeCreated', () => {
    test('puts the new notice on top, unread, and the status region says it', async () => {
      const { element, context } = await mountSection()

      context.publish(new Notice.Events.NoticeCreated(newNotice(), { sender: 'background' }))
      await settle()

      expect(entryIdsOf(element)[0]).toBe('notice-spec-new')
      expect(unreadIdsOf(element)).toContain('notice-spec-new')
      expect(element.querySelector('span[role="status"]').textContent).toContain('A new one')
    })
  })

  describe('#showDetails', () => {
    test('opens the notice, and marks it read while unread (UC53)', async () => {
      const { element, noticeOf } = await mountSection({ surface: 'sidePanel' })
      const { id } = noticeOf('onYourRemarkable')

      await openNotice(element, id)

      expect(detailOf(element).dataset.noticeId).toBe(id)
      expect(unreadIdsOf(element)).not.toContain(id)
      expect(await storedReadOf(id)).toBe(true)
    })

    test('pressing the open notice again moves focus to its details, and leaves nothing for later', async () => {
      const { element, context, noticeOf } = await mountSection({ surface: 'sidePanel', open: 'nearing50Days' })
      const { id } = noticeOf('nearing50Days')
      titleButtonOf(entryOf(element, id)).focus()

      await openNotice(element, id)
      expect(document.activeElement.id).toBe(`${detailOf(element).id}-title`)

      const other = titleButtonOf(entryOf(element, noticeOf('accessWithdrawn').id))
      other.focus()
      context.publish(new Notice.Events.NoticeCreated(newNotice(), { sender: 'background' }))
      await settle()
      expect(document.activeElement).toBe(other)
    })

    test('does not mark a read notice read again', async () => {
      const { element, noticeOf } = await mountSection()
      jest.spyOn(NoticesManagers.MarkRead, 'call')

      await openNotice(element, noticeOf('accessWithdrawn').id)

      expect(NoticesManagers.MarkRead.call).not.toHaveBeenCalled()
    })

    test('the item the layout gives opens a notice as its entry does, and marks it read once listed', async () => {
      const { element, noticeOf } = await mountSection({ surface: 'sidePanel', open: 'downloadsWaiting' })
      const { id } = noticeOf('downloadsWaiting')

      expect(detailOf(element).dataset.noticeId).toBe(id)
      expect(unreadIdsOf(element)).not.toContain(id)
      expect(await storedReadOf(id)).toBe(true)
    })
  })

  describe('#markAsRead', () => {
    test('marks the entry\'s notice read through Notices.MarkRead, and it shows read', async () => {
      const { element, noticeOf, idsOf } = await mountSection()
      const { id } = noticeOf('downloadsWaiting')

      inside(entryOf(element, id), 'ui--icon-button').click()
      await settle()

      expect(await storedReadOf(id)).toBe(true)
      expect(unreadIdsOf(element)).toEqual(idsOf(UNREAD_KINDS).filter(each => each !== id))
    })

    test('with "Unread only" on, the entry goes, and focus goes to the section\'s title', async () => {
      const { element, noticeOf } = await mountSection({ values: { unreadOnly: true } })
      const { id } = noticeOf('downloadsWaiting')

      inside(entryOf(element, id), 'ui--icon-button').click()
      await settle()

      expect(entryIdsOf(element)).not.toContain(id)
      expect(document.activeElement).toBe(headingOf(element))
    })

    test('a notice another page removed: its entry goes, focus goes to the section\'s title, and a danger Toast says it', async () => {
      const { element, noticeOf } = await mountSection()
      const { id } = noticeOf('downloadsWaiting')
      await (await Notice.find(id)).destroy()

      inside(entryOf(element, id), 'ui--icon-button').click()
      await settle()

      expect(entryIdsOf(element)).not.toContain(id)
      expect(document.activeElement).toBe(headingOf(element))
      expect(toastOf(element).dataset.variant).toBe('danger')
    })
  })

  describe('#markAllAsRead', () => {
    test('marks every notice read through Notices.MarkAllRead, says it in a Toast, and the button goes', async () => {
      const { element, idsOf } = await mountSection()
      const buttonsBefore = allInside(headerOf(element), 'ui--button')

      buttonsBefore[0].click()
      await settle()

      expect(buttonsBefore).toHaveLength(1)
      expect(await Promise.all(idsOf(UNREAD_KINDS).map(storedReadOf))).toEqual([true, true, true, true])
      expect(unreadIdsOf(element)).toEqual([])
      expect(allInside(headerOf(element), 'ui--button')).toEqual([])
      expect(toastOf(element).dataset.variant).toBe('default')
      expect(toastOf(element).textContent.trim()).not.toBe('')
      expect(document.activeElement.id).toBe(`${element.id}-list`)
    })

    test('a failure is said in a danger Toast, the notices stay unread, and focus stays where it is', async () => {
      quietErrors()
      const { element, context, idsOf } = await mountSection()
      jest.spyOn(NoticesManagers.MarkAllRead, 'call').mockRejectedValue(new Error('a bug'))
      allInside(headerOf(element), 'ui--button')[0].click()
      await settle()
      const field = element.querySelector('input[type="search"]')
      field.focus()

      context.publish(new Notice.Events.NoticeCreated(newNotice(), { sender: 'background' }))
      await settle()

      expect(toastOf(element).dataset.variant).toBe('danger')
      expect(unreadIdsOf(element)).toEqual(['notice-spec-new', ...idsOf(UNREAD_KINDS)])
      expect(document.activeElement).toBe(field)
    })
  })

  describe('#remove', () => {
    test('removes the notice through Notices.Delete at once, with no confirmation, and focus goes to the next entry', async () => {
      const { element, idsOf } = await mountSection()
      const [id, next] = idsOf(['failed', 'onYourRemarkable'])

      allInside(entryOf(element, id), 'ui--menu-item').at(-1).click()
      await settle()

      expect(await storedIds()).not.toContain(id)
      expect(element.querySelector('dialog[open]')).toBeNull()
      expect(entryIdsOf(element)).not.toContain(id)
      expect(document.activeElement).toBe(titleButtonOf(entryOf(element, next)))
    })

    test('removing the last notice moves focus to the section\'s title, where a later notice leaves it', async () => {
      const { element, context } = await mountSection({ seed: fixtures => { fixtures.notices = fixtures.notices.slice(0, 1) } })
      const [only] = entryIdsOf(element)

      allInside(entryOf(element, only), 'ui--menu-item').at(-1).click()
      await settle()
      const heading = headingOf(element)
      context.publish(new Notice.Events.NoticeCreated(newNotice(), { sender: 'background' }))
      await settle()

      expect(entryIdsOf(element)).toEqual(['notice-spec-new'])
      expect(document.activeElement).toBe(heading)
    })

    test('from the details closes them, as their notice is gone', async () => {
      const { element, noticeOf } = await mountSection({ open: 'accessWithdrawn' })

      allInside(detailOf(element), 'ui--button').at(-1).click()
      await settle()

      expect(detailOf(element)).toBeNull()
      expect(entryIdsOf(element)).not.toContain(noticeOf('accessWithdrawn').id)
    })

    test('says a failure in a danger Toast, and the entry stays', async () => {
      quietErrors()
      const { element, noticeOf } = await mountSection()
      const { id } = noticeOf('failed')
      jest.spyOn(NoticesManagers.Delete, 'call').mockRejectedValue(new Error('a bug'))

      allInside(entryOf(element, id), 'ui--menu-item').at(-1).click()
      await settle()

      expect(toastOf(element).dataset.variant).toBe('danger')
      expect(entryIdsOf(element)).toContain(id)
    })
  })

  describe('#askToRemoveAll', () => {
    test('opens the confirmation, and removes nothing', async () => {
      const { element, idsOf } = await mountSection()

      inside(headerOf(element), 'ui--menu-item').click()
      await settle()

      expect(element.querySelector('dialog').open).toBe(true)
      expect(await storedIds()).toEqual(idsOf(KINDS))
    })
  })

  describe('#removeAll', () => {
    test('confirming removes every notice through Notices.Clear, which leaves the empty state', async () => {
      const { element } = await mountSection({ values: { confirming: true } })
      const [, confirm] = element.querySelector('dialog').querySelectorAll('button')

      confirm.click()
      await settle()

      expect(await storedIds()).toEqual([])
      expect(entriesOf(element)).toEqual([])
      expect(inside(element, 'ui--blankslate')).not.toBeNull()
    })

    test('cancelling removes nothing and keeps the notices', async () => {
      const { element, idsOf } = await mountSection({ values: { confirming: true } })
      const [keep] = element.querySelector('dialog').querySelectorAll('button')

      keep.click()
      await settle()

      expect(await storedIds()).toEqual(idsOf(KINDS))
      expect(entryIdsOf(element)).toEqual(idsOf(KINDS))
      expect(element.querySelector('dialog').open).toBe(false)
    })
  })

  describe('#follow', () => {
    const navigationsOf = element => {
      const navigations = []
      element.addEventListener(`${SECTIONS.popup.identifier}:switch-section`, event => navigations.push(event.detail))
      return navigations
    }
    const followUpOf = (element, id) => inside(entryOf(element, id), 'ui--button')

    test.each([
      ['onYourRemarkable', { section: 'documents' }],
      ['nearing50Days', { section: 'documents' }],
      ['failed', { section: 'downloads' }],
      ['accessWithdrawn', { section: 'pairing' }]
    ])('a %s notice\'s asks the layout for its section with switchSection', async (kind, expected) => {
      const { element, noticeOf } = await mountSection()
      const notice = noticeOf(kind)
      const navigations = navigationsOf(element)

      followUpOf(element, notice.id).click()

      expect(navigations).toEqual([expected])
    })

    test('the same follow-up in the entry\'s menu does the same', async () => {
      const { element, noticeOf } = await mountSection()
      const notice = noticeOf('failed')
      const navigations = navigationsOf(element)

      allInside(entryOf(element, notice.id), 'ui--menu-item')[0].click()

      expect(navigations).toEqual([{ section: 'downloads' }])
    })

    test('the connection notice\'s checks the connection, and asks for no section', async () => {
      jest.spyOn(ConnectivityCheckManager, 'call').mockResolvedValue('connected')
      const { element, noticeOf } = await mountSection()
      const navigations = navigationsOf(element)

      followUpOf(element, noticeOf('connection').id).click()
      await settle()

      expect(ConnectivityCheckManager.call).toHaveBeenCalledTimes(1)
      expect(navigations).toEqual([])
    })

    test('Resume asks for no section and checks nothing, until Downloads.Resume exists (#332)', async () => {
      jest.spyOn(ConnectivityCheckManager, 'call')
      const { element, noticeOf } = await mountSection()
      const navigations = navigationsOf(element)

      followUpOf(element, noticeOf('downloadsWaiting').id).click()
      await settle()

      expect(navigations).toEqual([])
      expect(ConnectivityCheckManager.call).not.toHaveBeenCalled()
    })
  })

  describe('#checkConnection', () => {
    // the connection notice's entry, among the sample notices newest first
    const checkOf = element => inside(entriesOf(element)[KINDS.indexOf('connection')], 'ui--button')
    /** @returns {{ resolve: (state: string) => void, reject: (error: Error) => void }} the check, answered when the spec says */
    const pendingCheck = () => {
      const check = {}
      jest.spyOn(ConnectivityCheckManager, 'call').mockImplementation(() => new Promise((resolve, reject) => Object.assign(check, { resolve, reject })))
      return check
    }

    test('checks the cloud from the page: the button is loading meanwhile, then the state it found shows, with a Toast', async () => {
      const check = pendingCheck()
      const { element, context, valueOf } = await mountSection({ values: { cloudState: 'notConnected' } })
      jest.spyOn(context, 'send')

      checkOf(element).click()
      await settle()
      const whileChecking = { state: valueOf('cloudState'), loading: checkOf(element).dataset.loading }
      check.resolve('connected')
      await settle()

      expect(ConnectivityCheckManager.call).toHaveBeenCalledTimes(1)
      expect(context.send).not.toHaveBeenCalled()
      expect(whileChecking).toEqual({ state: 'checking', loading: 'true' })
      expect(valueOf('cloudState')).toBe('connected')
      expect(checkOf(element).dataset.loading).toBe('false')
      expect(toastOf(element).dataset.variant).toBe('default')
      expect(toastOf(element).textContent.trim()).not.toBe('')
    })

    test('shows the details\' button loading too', async () => {
      pendingCheck()
      const { element } = await mountSection({ open: 'connection' })

      allInside(detailOf(element), 'ui--button')[0].click()
      await settle()

      expect(allInside(detailOf(element), 'ui--button')[0].dataset.loading).toBe('true')
    })

    test('a press while it checks checks once', async () => {
      pendingCheck()
      const { element, section } = await mountSection()

      checkOf(element).click()
      await settle()
      section.checkConnection()

      expect(ConnectivityCheckManager.call).toHaveBeenCalledTimes(1)
    })

    test('an error that is not the cloud\'s gives the button back, with the state from before', async () => {
      const check = pendingCheck()
      const { element, valueOf } = await mountSection({ values: { cloudState: 'notConnected' } })
      const handled = quietErrors()

      checkOf(element).click()
      await settle()
      check.reject(new TypeError('a bug'))
      await settle()

      expect(valueOf('cloudState')).toBe('notConnected')
      expect(checkOf(element).dataset.loading).toBe('false')
      expect(handled).toHaveBeenCalled()
    })

    test.each([
      ['notConnected', check => check.resolve('notConnected')],
      ['noAccess', check => check.resolve('noAccess')],
      ['notConnected', check => check.reject(new BaseApi.ProtocolError('an answer YoLeo can\'t read'))]
    ])('shows %s when the check finds it', async (state, answer) => {
      const check = pendingCheck()
      const { element, valueOf } = await mountSection()

      checkOf(element).click()
      await settle()
      answer(check)
      await settle()

      expect(valueOf('cloudState')).toBe(state)
      expect(toastOf(element).textContent.trim()).not.toBe('')
    })
  })

  describe('#searchChanged', () => {
    test('keeps the notices whose title or message holds the words, and the count follows', async () => {
      const { element, noticeOf } = await mountSection()
      const countBefore = inside(element, 'ui--list-count-bar').textContent

      await search(element, 'BOARD')

      expect(entryIdsOf(element)).toEqual([noticeOf('failed').id])
      expect(inside(element, 'ui--list-count-bar').textContent).not.toBe(countBefore)
    })

    test('shows the no-results Blankslate when nothing matches, and its button clears the search and the filters', async () => {
      const { element, idsOf } = await mountSection()
      await pickFilter(element, { filter: 'unread' })
      await search(element, 'nothing like this')

      expect(timelineOf(element)).toBeNull()
      inside(inside(element, 'ui--blankslate'), 'ui--button').click()
      await settle()

      expect(entryIdsOf(element)).toEqual(idsOf(KINDS))
      expect(element.querySelector('input[type="search"]').value).toBe('')
      expect(allInside(element, 'ui--label')).toEqual([])
    })
  })

  describe('#filterChanged', () => {
    test('"Unread only" keeps the unread notices, with its token', async () => {
      const { element, idsOf } = await mountSection()

      await pickFilter(element, { filter: 'unread' })

      expect(entryIdsOf(element)).toEqual(idsOf(UNREAD_KINDS))
      expect(allInside(element, 'ui--label')).toHaveLength(1)
    })

    test('kinds add up, a token each, and a second pick takes one off', async () => {
      const { element, idsOf } = await mountSection()

      await pickFilter(element, { filter: 'kind', kind: 'failed' })
      await pickFilter(element, { filter: 'kind', kind: 'connection' })
      expect(entryIdsOf(element)).toEqual(idsOf(['failed', 'connection']))
      expect(allInside(element, 'ui--label')).toHaveLength(2)

      await pickFilter(element, { filter: 'kind', kind: 'failed' })
      expect(entryIdsOf(element)).toEqual(idsOf(['connection']))
    })

    test('when "Today" keeps the notices of today, in the user\'s time zone', async () => {
      const now = new Date().toISOString()
      const { element, noticeOf } = await mountSection({ seed: fixtures => { fixtures.notices[0].at = now } })

      await pickFilter(element, { filter: 'when', when: 'today' })

      expect(entryIdsOf(element)).toEqual([noticeOf('failed').id])
    })
  })

  describe('#removeFilter', () => {
    test('a token\'s remove takes its filter off', async () => {
      const { element, idsOf } = await mountSection()
      await pickFilter(element, { filter: 'unread' })

      inside(inside(element, 'ui--label'), 'ui--icon-button').click()
      await settle()

      expect(entryIdsOf(element)).toEqual(idsOf(KINDS))
      expect(allInside(element, 'ui--label')).toEqual([])
    })
  })

  describe('#clearFilters', () => {
    test('takes every filter off and keeps the search', async () => {
      const { element } = await mountSection()
      await search(element, 'reMarkable')
      await pickFilter(element, { filter: 'unread' })
      await pickFilter(element, { filter: 'kind', kind: 'connection' })
      const bar = inside(element, 'ui--search-filter-bar')
      const clear = [...bar.querySelectorAll('[data-component="ui--button"]')].at(-1)

      clear.click()
      await settle()

      expect(allInside(element, 'ui--label')).toEqual([])
      expect(element.querySelector('input[type="search"]').value).toBe('reMarkable')
    })
  })
})
