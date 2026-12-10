/**
 * @jest-environment jsdom
 */
import { TextComponent } from '../../../../src/lib/ui_framework/components/text_component.js'
import { ArgumentError } from '../../../../src/lib/ui_framework/errors.js'
import { mount } from '../../../support/components.js'

const LONG_TITLE = 'Attention Is All You Need: transformer models for sequence transduction, revised and extended'

describe('Text', () => {
  describe('.render', () => {
    test('renders a span in the content font at the medium size', async () => {
      const { element } = await mount(TextComponent, { slots: { default: '2.2 MB' } })

      expect(element.localName).toBe('span')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:m-0', 'tw:font-content', 'tw:text-sm', 'tw:leading-[22px]', 'tw:text-ink']))
      expect(element.dataset).toMatchObject({ font: 'content', size: 'medium' })
      expect(element.textContent).toBe('2.2 MB')
    })

    test.each(['p', 'div'])('renders as a %s', async (tag) => {
      const { element } = await mount(TextComponent, { tag, slots: { default: '2.2 MB' } })

      expect(element.localName).toBe(tag)
    })

    test('in the interface font, marks the element so the interface line height applies', async () => {
      const { element } = await mount(TextComponent, { font: 'ui', slots: { default: 'Try again' } })

      expect(element.classList).toContain('tw:font-ui')
      expect(element.classList).not.toContain('tw:font-content')
      expect(element.dataset.font).toBe('ui')
    })

    test.each([
      ['large', 'tw:text-base', 'tw:leading-[26px]', 'tw:data-[font=ui]:leading-6'],
      ['medium', 'tw:text-sm', 'tw:leading-[22px]', 'tw:data-[font=ui]:leading-5'],
      ['small', 'tw:text-xs', 'tw:leading-[18px]', 'tw:data-[font=ui]:leading-4']
    ])('the %s size sets its size and both line heights', async (size, ...classes) => {
      const { element } = await mount(TextComponent, { size, slots: { default: '2.2 MB' } })

      expect([...element.classList]).toEqual(expect.arrayContaining(classes))
    })

    test('the mediumSmall size sets 13px with one line height for either font', async () => {
      const { element } = await mount(TextComponent, { size: 'mediumSmall', font: 'ui', slots: { default: 'Saved as' } })

      expect(element.dataset.size).toBe('mediumSmall')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:text-[13px]', 'tw:leading-5']))
    })

    test('the xsmall size sets 11px with one line height for either font', async () => {
      const { element } = await mount(TextComponent, { size: 'xsmall', font: 'ui', slots: { default: '09:32' } })

      expect(element.dataset.size).toBe('xsmall')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:text-[11px]', 'tw:leading-[14px]']))
    })

    test.each([
      ['medium', 'tw:font-medium'],
      ['semibold', 'tw:font-semibold']
    ])('the %s weight adds %s', async (weight, name) => {
      const { element } = await mount(TextComponent, { weight, slots: { default: '2.2 MB' } })

      expect(element.classList).toContain(name)
      expect(element.dataset.weight).toBe(weight)
    })

    test.each([
      ['default', 'tw:text-ink'],
      ['muted', 'tw:text-ink-muted'],
      ['hint', 'tw:text-hint'],
      ['success', 'tw:text-success'],
      ['attention', 'tw:text-attention'],
      ['danger', 'tw:text-danger']
    ])('the %s tone adds %s and no other tone', async (tone, name) => {
      const { element } = await mount(TextComponent, { tone, slots: { default: '2.2 MB' } })
      const colours = [...element.classList].filter(className => className.startsWith('tw:text-') && !/^tw:text-(xs|sm|base)$/.test(className))

      expect(colours).toEqual([name])
    })

    test('with tabular figures, adds tw:tabular-nums', async () => {
      const { element } = await mount(TextComponent, { tabular: true, slots: { default: '2.2 MB' } })

      expect(element.classList).toContain('tw:tabular-nums')
      expect(element.dataset.tabular).toBe('true')
    })

    test.each([
      ['oneLine', ['tw:block', 'tw:min-w-0', 'tw:truncate']],
      ['twoLines', ['tw:min-w-0', 'tw:line-clamp-2', 'tw:wrap-break-word']]
    ])('truncated to %s, cuts it only visually: no title, the whole text in the DOM', async (truncate, classes) => {
      const { element } = await mount(TextComponent, { truncate, slots: { default: LONG_TITLE } })

      expect([...element.classList]).toEqual(expect.arrayContaining(classes))
      expect(element.hasAttribute('title')).toBe(false)
      expect(element.textContent).toBe(LONG_TITLE)
    })

    test.each(['h3', 'li'])('refuses the %s tag', async (tag) => {
      const rendering = mount(TextComponent, { tag, slots: { default: '2.2 MB' } })

      await expect(rendering).rejects.toThrow(ArgumentError)
      await expect(rendering).rejects.toHaveProperty('component', 'yo-ui--text')
    })

    test.each([
      ['tone', 'loud'],
      ['truncate', 'threeLines']
    ])('refuses an unknown %s', async (option, key) => {
      await expect(mount(TextComponent, { [option]: key, slots: { default: '2.2 MB' } })).rejects.toThrow(ArgumentError)
    })

    test('refuses a missing default slot', async () => {
      await expect(mount(TextComponent)).rejects.toThrow(ArgumentError)
    })
  })
})
