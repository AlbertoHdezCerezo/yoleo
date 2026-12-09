/**
 * @jest-environment jsdom
 */
import {
  SECTIONS, detailOf, entryOf, inside, mountSection, openNotice, settle, timelineOf, titleButtonOf
} from '../../../../../support/notices_section.js'

// What the side panel's section draws its own way; what every surface shares is in base_notices_section.test.js.
describe('Surfaces.SidePanel.Sections.NoticesSection', () => {
  describe('.render', () => {
    test('draws the timeline in a side panel Layout.Section, with no frame and nothing pinned until a notice opens', async () => {
      const { element } = await mountSection({ surface: 'sidePanel' })
      const drawn = inside(element, 'layout--section')

      expect(SECTIONS.sidePanel.surface).toBe('sidePanel')
      expect(drawn.dataset.surface).toBe('sidePanel')
      expect(inside(element, 'layout--panel-frame')).toBeNull()
      expect(drawn.contains(timelineOf(element))).toBe(true)
      expect(inside(element, 'layout--side-panel-pinned-area')).toBeNull()
    })
  })

  describe('#showDetails', () => {
    test('pins the details above the timeline, makes the entry current, and focus goes to their title', async () => {
      const { element, noticeOf } = await mountSection({ surface: 'sidePanel' })
      const { id } = noticeOf('connection')

      await openNotice(element, id)

      expect(inside(element, 'layout--side-panel-pinned-area').contains(detailOf(element))).toBe(true)
      expect(detailOf(element).dataset.surface).toBe('sidePanel')
      expect(timelineOf(element)).not.toBeNull()
      expect(entryOf(element, id).dataset.current).toBe('true')
      expect(document.activeElement.id).toBe(`${detailOf(element).id}-title`)
    })
  })

  describe('#closeDetails', () => {
    test('Close unpins the details, and focus goes back to the entry', async () => {
      const { element, noticeOf } = await mountSection({ surface: 'sidePanel', open: 'nearing50Days' })
      const pinned = inside(element, 'layout--side-panel-pinned-area')

      inside(pinned, 'ui--icon-button').click()
      await settle()

      expect(inside(element, 'layout--side-panel-pinned-area')).toBeNull()
      expect(document.activeElement).toBe(titleButtonOf(entryOf(element, noticeOf('nearing50Days').id)))
    })
  })

  describe('#follow', () => {
    test('asks the layout for Downloads with its own switch-section event', async () => {
      const { element, noticeOf } = await mountSection({ surface: 'sidePanel' })
      const asked = []
      element.addEventListener('yo-surfaces--side-panel--sections--notices-section:switch-section', event => asked.push(event.detail))

      inside(entryOf(element, noticeOf('failed').id), 'ui--button').click()

      expect(asked).toEqual([{ section: 'downloads' }])
    })
  })
})
