/**
 * @jest-environment jsdom
 */
import {
  SECTIONS, detailOf, entryOf, inside, mountSection, openNotice, timelineOf
} from '../../../../../support/notices_section.js'

// What the Manager's section draws its own way; what every surface shares is in base_notices_section.test.js.
describe('Surfaces.Manager.Sections.NoticesSection', () => {
  describe('.render', () => {
    test('draws the timeline in a Manager Layout.Section, beside the placeholder while no notice is open', async () => {
      const { element } = await mountSection({ surface: 'manager' })
      const drawn = inside(element, 'layout--section')
      const layout = inside(element, 'layout--list-detail-layout')

      expect(SECTIONS.manager.surface).toBe('manager')
      expect(drawn.dataset.surface).toBe('manager')
      expect(inside(element, 'layout--manager-page')).toBeNull()
      expect(layout.contains(timelineOf(element))).toBe(true)
      expect(inside(layout, 'ui--blankslate')).not.toBeNull()
      expect(detailOf(element)).toBeNull()
    })
  })

  describe('#showDetails', () => {
    test('shows the details in the pane beside the timeline, and makes the entry current', async () => {
      const { element, noticeOf } = await mountSection({ surface: 'manager' })
      const { id } = noticeOf('onYourRemarkable')

      await openNotice(element, id)

      expect(inside(element, 'layout--list-detail-layout').contains(detailOf(element))).toBe(true)
      expect(detailOf(element).dataset.surface).toBe('manager')
      expect(entryOf(element, id).dataset.current).toBe('true')
      expect(document.activeElement.id).toBe(`${detailOf(element).id}-title`)
    })
  })

  describe('#follow', () => {
    test('asks the layout for the pairing with its own switch-section event', async () => {
      const { element, noticeOf } = await mountSection({ surface: 'manager' })
      const asked = []
      element.addEventListener('yo-surfaces--manager--sections--notices-section:switch-section', event => asked.push(event.detail))

      inside(entryOf(element, noticeOf('accessWithdrawn').id), 'ui--button').click()

      expect(asked).toEqual([{ section: 'pairing' }])
    })
  })
})
