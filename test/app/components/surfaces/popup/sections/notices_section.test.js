/**
 * @jest-environment jsdom
 */
import {
  SECTIONS, detailOf, entryIdsOf, entryOf, inside, mountSection, openNotice, pickFilter, settle, storedReadOf, timelineOf,
  titleButtonOf
} from '../../../../../support/notices_section.js'

// What the popup's section draws its own way; what every surface shares is in base_notices_section.test.js.
describe('Surfaces.Popup.Sections.NoticesSection', () => {
  describe('.render', () => {
    test('draws the timeline in a popup Layout.Section, with no frame and no pinned block', async () => {
      const { element } = await mountSection()
      const drawn = inside(element, 'layout--section')

      expect(SECTIONS.popup.surface).toBe('popup')
      expect(drawn.dataset.surface).toBe('popup')
      expect(inside(element, 'layout--panel-frame')).toBeNull()
      expect(drawn.contains(timelineOf(element))).toBe(true)
      expect(inside(element, 'layout--side-panel-pinned-area')).toBeNull()
    })
  })

  describe('#showDetails', () => {
    test('drills in: the details instead of the timeline, under a header with Back, which takes the focus', async () => {
      const { element, noticeOf } = await mountSection()
      const { id } = noticeOf('onYourRemarkable')

      await openNotice(element, id)

      expect(detailOf(element).dataset.noticeId).toBe(id)
      expect(detailOf(element).dataset.surface).toBe('popup')
      expect(timelineOf(element)).toBeNull()
      expect(document.activeElement.id).toBe(`${element.id}-back`)
      expect(await storedReadOf(id)).toBe(true)
    })
  })

  describe('#closeDetails', () => {
    test('Back shows the timeline again, with the filters kept and focus on the entry', async () => {
      const { element, noticeOf } = await mountSection()
      const { id } = noticeOf('failed')
      await pickFilter(element, { filter: 'kind', kind: 'failed' })
      await openNotice(element, id)

      element.querySelector(`#${element.id}-back`).click()
      await settle()

      expect(detailOf(element)).toBeNull()
      expect(entryIdsOf(element)).toEqual([id])
      expect(document.activeElement).toBe(titleButtonOf(entryOf(element, id)))
    })
  })

  describe('#follow', () => {
    test('asks the layout for Documents with its own switch-section event', async () => {
      const { element, noticeOf } = await mountSection()
      const asked = []
      element.addEventListener('yo-surfaces--popup--sections--notices-section:switch-section', event => asked.push(event.detail))

      inside(entryOf(element, noticeOf('onYourRemarkable').id), 'ui--button').click()

      expect(asked).toEqual([{ section: 'documents' }])
    })
  })
})
