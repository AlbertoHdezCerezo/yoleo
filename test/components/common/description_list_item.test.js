/**
 * @jest-environment jsdom
 */
import { DescriptionListItemController } from '../../../src/components/common/description_list_item_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'

const SLOTS = { term: 'Folder', default: '/YoLeo' }
const TRUNCATED = ['tw:[&>dd]:block', 'tw:[&>dd]:truncate']

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

describe('DescriptionListItem', () => {
  describe('.render', () => {
    test('renders a div with the term in a dt and the value in a dd', async () => {
      const { element } = await mount(DescriptionListItemController, { slots: SLOTS })
      const [term, value] = element.children

      expect(element.localName).toBe('div')
      expect(term.localName).toBe('dt')
      expect(term.textContent).toBe('Folder')
      expect(value.localName).toBe('dd')
      expect(value.textContent).toBe('/YoLeo')
    })

    test('a row lines up on the list\'s columns, and reads its stacked and divided looks from the list', async () => {
      const { element } = await mount(DescriptionListItemController, { slots: SLOTS })

      expect([...element.classList]).toEqual(expect.arrayContaining([
        'tw:col-span-2', 'tw:grid', 'tw:grid-cols-subgrid',
        'tw:group-data-[layout=stacked]/dl:col-span-1', 'tw:group-data-[layout=stacked]/dl:flex', 'tw:group-data-[layout=stacked]/dl:flex-col',
        'tw:group-data-[divided=true]/dl:py-2.5', 'tw:group-data-[divided=true]/dl:border-b', 'tw:group-data-[divided=true]/dl:first:border-t'
      ]))
    })

    test('the label is the muted interface font and the value the content font, each with the small size\'s text', async () => {
      const { element } = await mount(DescriptionListItemController, { slots: SLOTS })
      const [term, value] = element.children

      const termText = term.firstElementChild

      expect(termText.dataset.controller).toBe('yo-common--text')
      expect({ ...termText.dataset }).toEqual(expect.objectContaining({ font: 'ui', size: 'mediumSmall', weight: 'semibold', tone: 'muted' }))
      expect(termText.classList).toContain('tw:group-data-[size=small]/dl:text-xs')
      expect([...value.classList]).toEqual(expect.arrayContaining([
        'tw:font-content', 'tw:text-ink', 'tw:text-[15px]', 'tw:[overflow-wrap:anywhere]', 'tw:group-data-[size=small]/dl:text-sm'
      ]))
    })

    test('by default does not cut its value', async () => {
      const { element } = await mount(DescriptionListItemController, { slots: SLOTS })

      expect(element.dataset.truncate).toBe('false')
      TRUNCATED.forEach(name => expect(element.classList).not.toContain(name))
    })

    test('truncate cuts the value to one line', async () => {
      const { element } = await mount(DescriptionListItemController, { truncate: true, slots: SLOTS })

      expect(element.dataset.truncate).toBe('true')
      expect([...element.classList]).toEqual(expect.arrayContaining(TRUNCATED))
    })

    test.each([
      ['term', { default: '/YoLeo' }],
      ['value', { term: 'Folder' }]
    ])('a row without its %s is refused', (_, slots) => {
      const error = errorFrom(() => DescriptionListItemController.render({ slots }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--description-list-item')
    })

    test('renders only as a div', () => {
      expect(() => DescriptionListItemController.render({ tag: 'li', slots: SLOTS })).toThrow(ArgumentError)
    })
  })
})
