/**
 * @jest-environment jsdom
 */
import { render } from 'lit-html'
import * as Common from '../../../src/components/common/index.js'
import Skeleton from '../../../src/components/common/skeleton_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'

const BLOCK = ['tw:block', 'tw:bg-sunk', 'tw:animate-yo-blink', 'tw:motion-safe:[animation-iteration-count:3]', 'tw:motion-reduce:animate-none']

// Renders the skeleton again in the same place, as its parent's template
// does; Stimulus reports the value changes from a MutationObserver.
const renderedAgain = async (element, args) => {
  render(Skeleton.render(args), element.parentElement)
  await Promise.resolve()
}

describe('Skeleton', () => {
  test('is the Common namespace\'s Skeleton', () => {
    expect(Common.Skeleton).toBe(Skeleton)
  })

  describe('.render', () => {
    test('renders an empty box, hidden from screen readers, blinking three times in the sunk fill', async () => {
      const { element } = await mount(Skeleton)

      expect(element.localName).toBe('span')
      expect(element.textContent).toBe('')
      expect(element.getAttribute('aria-hidden')).toBe('true')
      expect(element.dataset.variant).toBe('box')
      expect([...element.classList]).toEqual(expect.arrayContaining(BLOCK))
    })

    test('a box defaults to the full width and 16px high', async () => {
      const { element } = await mount(Skeleton)

      expect(element.style.width).toBe('100%')
      expect(element.style.height).toBe('16px')
    })

    test('a box takes its width and height on its style', async () => {
      const { element } = await mount(Skeleton, { values: { width: '52px', height: '68px' } })

      expect(element.style.width).toBe('52px')
      expect(element.style.height).toBe('68px')
    })

    test.each([
      ['title', 'tw:h-4'],
      ['text', 'tw:h-3']
    ])('a %s line has its own height class and only a width on its style', async (variant, heightClass) => {
      const { element } = await mount(Skeleton, { variant, values: { width: '60%' } })

      expect(element.dataset.variant).toBe(variant)
      expect(element.classList).toContain(heightClass)
      expect(element.style.width).toBe('60%')
      expect(element.style.height).toBe('')
    })

    test.each([
      ['a height with a title', { variant: 'title', values: { height: '20px' } }],
      ['a height with a text line', { variant: 'text', values: { height: '20px' } }],
      ['a width that is not a length', { values: { width: 'red; display: none' } }],
      ['a height that is not a length', { values: { height: '10vh' } }]
    ])('with %s, raises an ArgumentError naming the component', (_, args) => {
      const rendering = () => render(Skeleton.render(args), document.createElement('div'))

      expect(rendering).toThrow(expect.objectContaining({ constructor: ArgumentError, component: 'yo-common--skeleton' }))
    })
  })

  // The parent renders again with new arguments, as a list does when its rows change.
  describe('#widthValueChanged', () => {
    test('a new width from the parent updates the style', async () => {
      const { element } = await mount(Skeleton, { variant: 'text', values: { width: '70%' } })
      await renderedAgain(element, { variant: 'text', values: { width: '45%' } })

      expect(element.style.width).toBe('45%')
    })
  })

  describe('#heightValueChanged', () => {
    test('a new height from the parent updates the box\'s style', async () => {
      const { element } = await mount(Skeleton, { values: { height: '68px' } })
      await renderedAgain(element, { values: { height: '40px' } })

      expect(element.style.height).toBe('40px')
    })
  })

  describe('#variantValueChanged', () => {
    test('a box turned into a line drops the box\'s height', async () => {
      const { element } = await mount(Skeleton, { values: { width: '60%' } })
      await renderedAgain(element, { variant: 'title', values: { width: '60%' } })

      expect(element.classList).toContain('tw:h-4')
      expect(element.style.height).toBe('')
    })
  })
})
