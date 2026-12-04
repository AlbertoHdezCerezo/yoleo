/**
 * @jest-environment jsdom
 */
import { html, render } from 'lit-html'
import * as Common from '../../../src/components/common/index.js'
import DescriptionList from '../../../src/components/common/description_list_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'

const ITEMS = [
  { slots: { term: 'Name', default: 'Attention Is All You Need' } },
  { slots: { term: 'Folder', default: '/YoLeo' } },
  { slots: { term: 'Format', default: 'PDF · 1.3 MB · 24 pages' } }
]

const COLUMNS = 'tw:grid-cols-[fit-content(40%)_minmax(0,1fr)]'
const STACKED = ['tw:grid-cols-[minmax(0,1fr)]', 'tw:not-data-[divided=true]:gap-y-3']

const errorFrom = (render) => {
  try {
    render()
  } catch (error) {
    return error
  }
}

/** @returns {{ tag: string, term: string, value: string }[]} each row's element, label and value, in order */
const rowsOf = (element) => [...element.children].map(row => ({
  tag: row.localName,
  term: row.querySelector('dt').textContent,
  value: row.querySelector('dd').textContent
}))

describe('DescriptionList', () => {
  describe('.render', () => {
    test('renders a dl with one row per item, in order, each with its term and value', async () => {
      const { element } = await mount(DescriptionList, { slots: { items: ITEMS } })

      expect(element.localName).toBe('dl')
      expect(element.classList).toContain('tw:group/dl')
      expect(rowsOf(element)).toEqual([
        { tag: 'div', term: 'Name', value: 'Attention Is All You Need' },
        { tag: 'div', term: 'Folder', value: '/YoLeo' },
        { tag: 'div', term: 'Format', value: 'PDF · 1.3 MB · 24 pages' }
      ])
      expect([...element.children].map(row => row.dataset.controller)).toEqual(Array(3).fill('yo-common--description-list-item'))
    })

    test('by default lays out medium columns, not divided', async () => {
      const { element } = await mount(DescriptionList, { slots: { items: ITEMS } })

      expect(element.dataset).toMatchObject({ layout: 'columns', size: 'medium', divided: 'false' })
      expect([...element.classList]).toEqual(expect.arrayContaining([COLUMNS, 'tw:gap-x-4', 'tw:gap-y-1.5']))
      STACKED.forEach(name => expect(element.classList).not.toContain(name))
    })

    test('stacked puts the rows in one column and widens the row gap', async () => {
      const { element } = await mount(DescriptionList, { layout: 'stacked', slots: { items: ITEMS } })

      expect(element.dataset.layout).toBe('stacked')
      expect([...element.classList]).toEqual(expect.arrayContaining(STACKED))
      expect(element.classList).not.toContain(COLUMNS)
    })

    test('small swaps the row gap', async () => {
      const { element } = await mount(DescriptionList, { size: 'small', slots: { items: ITEMS } })

      expect(element.dataset.size).toBe('small')
      expect(element.classList).toContain('tw:gap-y-1')
      expect(element.classList).not.toContain('tw:gap-y-1.5')
    })

    test('divided drops the row gap, the rows carrying their own padding', async () => {
      const { element } = await mount(DescriptionList, { divided: true, slots: { items: ITEMS } })

      expect(element.dataset.divided).toBe('true')
      expect(element.classList).toContain('tw:data-[divided=true]:gap-y-0')
    })

    test('a value can be a template, rendered inside its dd', async () => {
      const value = html`<strong>Downloaded</strong>`
      const { element } = await mount(DescriptionList, { slots: { items: [{ slots: { term: 'State', default: value } }] } })

      expect(element.querySelector('dd > strong').textContent).toBe('Downloaded')
    })

    test.each([
      ['missing', {}],
      ['empty', { items: [] }]
    ])('%s items are refused', (_, slots) => {
      const error = errorFrom(() => DescriptionList.render({ slots }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--description-list')
    })

    test.each([
      ['plain text', 'Name'],
      ['options of another kind', { label: 'Name' }]
    ])('items given as %s are refused by the item', (_, item) => {
      const error = errorFrom(() => DescriptionList.render({ slots: { items: [item] } }))

      expect(error).toBeInstanceOf(ArgumentError)
      expect(error.component).toBe('yo-common--description-list-item')
    })

    test('renders only as a dl', () => {
      expect(() => DescriptionList.render({ tag: 'div', slots: { items: ITEMS } })).toThrow(ArgumentError)
    })

    test('new items render the rows again', async () => {
      const { element } = await mount(DescriptionList, { slots: { items: ITEMS } })

      render(DescriptionList.render({ slots: { items: [ITEMS[1], { slots: { term: 'Started', default: '4 Dec 2026' } }] } }), element.parentElement)

      expect(rowsOf(element)).toEqual([
        { tag: 'div', term: 'Folder', value: '/YoLeo' },
        { tag: 'div', term: 'Started', value: '4 Dec 2026' }
      ])
    })
  })

  describe('Common index', () => {
    test('exports DescriptionList, and not its item', () => {
      expect(Common.DescriptionList).toBe(DescriptionList)
      expect(Common).not.toHaveProperty('DescriptionListItem')
    })
  })
})
