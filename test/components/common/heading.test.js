/**
 * @jest-environment jsdom
 */
import { HeadingController } from '../../../src/components/common/heading_controller.js'
import * as Common from '../../../src/components/common/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'

const SIZE_CLASSES = {
  display: ['tw:text-4xl', 'tw:font-semibold', 'tw:tracking-[-0.02em]', 'tw:[&>svg]:size-8'],
  large: ['tw:text-3xl', 'tw:font-semibold', 'tw:tracking-[-0.015em]', 'tw:[&>svg]:size-7'],
  medium: ['tw:text-2xl', 'tw:font-medium', 'tw:tracking-[-0.01em]', 'tw:[&>svg]:size-6'],
  small: ['tw:text-xl', 'tw:font-medium', 'tw:[&>svg]:size-5'],
  xsmall: ['tw:text-base', 'tw:leading-[22px]', 'tw:font-semibold', 'tw:[&>svg]:size-4', 'tw:[&>svg]:mt-0.75']
}

describe('Heading', () => {
  describe('.render', () => {
    test('renders an h2 in the content font with the medium size', async () => {
      const { element } = await mount(HeadingController, { slots: { default: 'Downloads' } })

      expect(element.localName).toBe('h2')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:m-0', 'tw:font-content', 'tw:text-ink', ...SIZE_CLASSES.medium]))
      expect(element.dataset.size).toBe('medium')
      expect(element.textContent).toBe('Downloads')
    })

    test.each(['h1', 'h2', 'h3', 'h4', 'h5', 'h6'])('renders the %s level with any size', async (tag) => {
      const { element } = await mount(HeadingController, { tag, size: 'xsmall', slots: { default: 'Downloads' } })

      expect(element.localName).toBe(tag)
      expect(element.dataset.size).toBe('xsmall')
    })

    test.each(Object.keys(SIZE_CLASSES))('the %s size adds only its own classes', async (size) => {
      const { element } = await mount(HeadingController, { size, slots: { default: 'Downloads' } })
      const othersOnly = Object.entries(SIZE_CLASSES)
        .filter(([other]) => other !== size)
        .flatMap(([, classes]) => classes)
        .filter(name => !SIZE_CLASSES[size].includes(name))

      expect([...element.classList]).toEqual(expect.arrayContaining(SIZE_CLASSES[size]))
      othersOnly.forEach(name => expect(element.classList).not.toContain(name))
    })

    test('places a template in the default slot', async () => {
      const { element } = await mount(HeadingController, { tag: 'h1', slots: { default: Common.Eyebrow.render({ slots: { default: 'Step 2 of 4' } }) } })

      expect(element.querySelector('[data-controller="yo-common--eyebrow"]').textContent).toBe('Step 2 of 4')
    })

    test('with a leading visual, places a decorative icon before the title', async () => {
      const { element } = await mount(HeadingController, { slots: { default: 'Papers', leadingVisual: { values: { name: 'folder' } } } })
      const [icon, title] = element.children

      expect(icon.dataset.controller).toBe('yo-common--icon')
      expect(icon.getAttribute('data-yo-common--icon-name-value')).toBe('folder')
      expect(icon.getAttribute('aria-hidden')).toBe('true')
      expect(title.textContent).toBe('Papers')
      expect(element.textContent).toBe('Papers')
    })

    test('with a trailing visual, places the icon after the title', async () => {
      const { element } = await mount(HeadingController, { slots: { default: 'arxiv.org', trailingVisual: { values: { name: 'external' } } } })
      const [title, icon] = element.children

      expect(title.textContent).toBe('arxiv.org')
      expect(icon.dataset.controller).toBe('yo-common--icon')
    })

    test('without a visual, places the title alone', async () => {
      const { element } = await mount(HeadingController, { slots: { default: 'Downloads' } })

      expect(element.children).toHaveLength(0)
    })

    test.each([
      ['text', 'folder'],
      ['an icon name outside the set', { values: { name: 'rocket' } }]
    ])('refuses %s as a visual', async (_, leadingVisual) => {
      await expect(mount(HeadingController, { slots: { default: 'Papers', leadingVisual } })).rejects.toThrow(ArgumentError)
    })

    test.each(['div', 'p'])('refuses the %s tag', async (tag) => {
      const rendering = mount(HeadingController, { tag, slots: { default: 'Downloads' } })

      await expect(rendering).rejects.toThrow(ArgumentError)
      await expect(rendering).rejects.toHaveProperty('component', 'yo-common--heading')
    })

    test('refuses a missing default slot', async () => {
      await expect(mount(HeadingController)).rejects.toThrow(ArgumentError)
    })
  })
})
