/**
 * @jest-environment jsdom
 */
import Eyebrow from '../../../src/components/common/eyebrow_controller.js'
import * as Common from '../../../src/components/common/index.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'

describe('Eyebrow', () => {
  describe('.render', () => {
    test('renders a span in small caps, with the text in sentence case', async () => {
      const { element } = await mount(Eyebrow, { slots: { default: 'On this page' } })

      expect(element.localName).toBe('span')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:font-ui', 'tw:text-xs', 'tw:font-semibold', 'tw:tracking-[0.1em]', 'tw:uppercase', 'tw:text-hint']))
      expect(element.textContent).toBe('On this page')
    })

    test('renders as a p', async () => {
      const { element } = await mount(Eyebrow, { tag: 'p', slots: { default: 'Sites' } })

      expect(element.localName).toBe('p')
    })

    test('lets the caller switch a class off', async () => {
      const { element } = await mount(Eyebrow, { classes: { 'tw:text-hint': false }, slots: { default: 'Sites' } })

      expect(element.classList).not.toContain('tw:text-hint')
      expect(element.classList).toContain('tw:uppercase')
    })

    test('refuses the h2 tag', async () => {
      const rendering = mount(Eyebrow, { tag: 'h2', slots: { default: 'Sites' } })

      await expect(rendering).rejects.toThrow(ArgumentError)
      await expect(rendering).rejects.toHaveProperty('component', 'yo-common--eyebrow')
    })

    test('refuses a missing default slot', async () => {
      await expect(mount(Eyebrow)).rejects.toThrow(ArgumentError)
    })
  })

  test('is exported by the Common index', () => {
    expect(Common.Eyebrow).toBe(Eyebrow)
  })
})
