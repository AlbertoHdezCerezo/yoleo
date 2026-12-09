/**
 * @jest-environment jsdom
 */
import { render } from 'lit-html'
import { AvatarController } from '../../../src/components/common/avatar_controller.js'
import { ArgumentError } from '../../../src/lib/ui_framework/errors.js'
import { mount } from '../../support/components.js'

const FRAME = ['tw:inline-flex', 'tw:overflow-hidden', 'tw:border', 'tw:border-edge']
const MEDIUM_SIZE = ['tw:size-8', 'tw:text-xs', 'tw:font-ui', 'tw:font-semibold', 'tw:uppercase']
const DEFAULT_LOOK = ['tw:bg-sunk', 'tw:text-ink']

// Pictures are never loaded in jsdom: an `error` event stands for one that fails.
const PICTURE = 'data:image/png;base64,cGljdHVyZQ=='
const OTHER_PICTURE = 'data:image/png;base64,b3RoZXI='

// Stimulus reports value changes from a MutationObserver.
const nextTick = () => new Promise(resolve => setTimeout(resolve))

const breakPicture = async (element) => {
  element.querySelector('img').dispatchEvent(new Event('error'))
  await nextTick()
}

describe('Avatar', () => {
  describe('.render', () => {
    test('renders a span with the frame, the medium size and the default look', async () => {
      const { element } = await mount(AvatarController, { values: { name: 'Alberto Hernandez' } })

      expect(element.localName).toBe('span')
      expect(element.dataset.size).toBe('medium')
      expect(element.dataset.variant).toBe('default')
      expect([...element.classList]).toEqual(expect.arrayContaining([...FRAME, ...MEDIUM_SIZE, ...DEFAULT_LOOK]))
    })

    test.each([
      ['small', ['tw:size-6', 'tw:text-[10px]', 'tw:font-ui', 'tw:font-semibold', 'tw:uppercase']],
      ['mediumLarge', ['tw:size-9', 'tw:text-[11px]', 'tw:font-ui', 'tw:font-semibold', 'tw:uppercase']],
      ['large', ['tw:size-14', 'tw:text-lg', 'tw:font-ui', 'tw:font-semibold', 'tw:uppercase']],
      ['xlarge', ['tw:size-24', 'tw:text-3xl', 'tw:font-content', 'tw:font-medium', 'tw:normal-case']]
    ])('the %s size writes its data attribute and swaps the size classes', async (size, classes) => {
      const { element } = await mount(AvatarController, { size, values: { name: 'Alberto Hernandez' } })

      expect(element.dataset.size).toBe(size)
      expect([...element.classList]).toEqual(expect.arrayContaining(classes))
      MEDIUM_SIZE.filter(name => !classes.includes(name)).forEach(name => expect(element.classList).not.toContain(name))
    })

    test('xlarge draws the initials in Literata, never in the interface font in capitals', async () => {
      const { element } = await mount(AvatarController, { size: 'xlarge', values: { name: 'Alberto Hernandez' } })

      expect(element.classList).toContain('tw:font-content')
      expect(element.classList).not.toContain('tw:font-ui')
      expect(element.classList).not.toContain('tw:uppercase')
    })

    test('the ink variant writes its data attribute and inverts the fill and text', async () => {
      const { element } = await mount(AvatarController, { variant: 'ink', values: { name: 'Alberto Hernandez' } })

      expect(element.dataset.variant).toBe('ink')
      expect([...element.classList]).toEqual(expect.arrayContaining(['tw:bg-ink', 'tw:text-on-ink']))
      DEFAULT_LOOK.forEach(name => expect(element.classList).not.toContain(name))
    })

    test('with a name, it is an image named after the person, showing the initials hidden from screen readers', async () => {
      const { element } = await mount(AvatarController, { values: { name: 'Alberto Hernandez' } })
      const initials = element.querySelector('span')

      expect(element.getAttribute('role')).toBe('img')
      expect(element.getAttribute('aria-label')).toBe('Alberto Hernandez')
      expect(element.hasAttribute('aria-hidden')).toBe(false)
      expect(initials.getAttribute('aria-hidden')).toBe('true')
      expect(initials.textContent).toBe('AH')
    })

    test('the initials have an id of their own, for a button around the avatar to include them in its name', async () => {
      const { element } = await mount(AvatarController, { id: 'profile-avatar', values: { name: 'Alberto Hernandez' } })

      expect(element.querySelector('span').id).toBe('profile-avatar-initials')
    })

    test('with a picture, it shows the picture with an empty alt, and no initials', async () => {
      const { element } = await mount(AvatarController, { values: { name: 'Alberto Hernandez' }, props: { src: PICTURE } })
      const picture = element.querySelector('img')

      expect(picture.getAttribute('src')).toBe(PICTURE)
      expect(picture.getAttribute('alt')).toBe('')
      expect(picture.classList).toContain('tw:object-cover')
      expect(element.textContent.trim()).toBe('')
    })

    test('never writes the picture on its own element', async () => {
      const { element } = await mount(AvatarController, { values: { name: 'Alberto Hernandez' }, props: { src: PICTURE } })

      expect([...element.attributes].map(({ value }) => value)).not.toContain(PICTURE)
    })

    test('with no name and no picture, it shows the person figure at half the size and is hidden', async () => {
      const { element } = await mount(AvatarController)
      const figure = element.querySelector('svg')

      expect(element.getAttribute('aria-hidden')).toBe('true')
      expect(element.hasAttribute('role')).toBe(false)
      expect(element.hasAttribute('aria-label')).toBe(false)
      expect(figure.getAttribute('data-yo-common--icon-name-value')).toBe('person')
      expect(figure.classList).toContain('tw:size-1/2')
      expect(figure.classList).not.toContain('tw:size-4')
    })

    test('the figure takes its colour from the avatar\'s variant: muted on default, paper on ink', async () => {
      const { element } = await mount(AvatarController, { variant: 'ink' })
      const figure = element.querySelector('svg')

      expect(figure.classList).toContain('tw:[[data-variant=default]>&]:text-ink-muted')
      expect(figure.classList).toContain('tw:[[data-variant=ink]>&]:text-on-ink')
    })

    test('a name of only spaces counts as no name: the figure, hidden', async () => {
      const { element } = await mount(AvatarController, { values: { name: '   ' } })

      expect(element.getAttribute('aria-hidden')).toBe('true')
      expect(element.hasAttribute('role')).toBe(false)
      expect(element.hasAttribute('aria-label')).toBe(false)
      expect(element.querySelector('svg')).not.toBeNull()
    })

    test('renders only as a span', () => {
      expect(() => AvatarController.render({ tag: 'div' })).toThrow(ArgumentError)
    })
  })

  describe('.initials', () => {
    test.each([
      ['Alberto Hernandez Cerezo', 'AH'],
      ['alberto', 'A'],
      ['Élodie Ünal', 'ÉÜ'],
      ['  Alberto   Hernandez  ', 'AH'],
      ['山田太郎', '山']
    ])('%p gives %p', (name, initials) => {
      expect(AvatarController.initials(name)).toBe(initials)
    })

    test('keeps a letter written with combining marks whole', () => {
      // "E" + combining acute accent, "U" + combining diaeresis
      expect(AvatarController.initials('E\u0301lodie U\u0308nal')).toBe('E\u0301U\u0308')
    })
  })

  describe('#pictureBroke', () => {
    test('a picture that fails to load shows the initials instead', async () => {
      const { element } = await mount(AvatarController, { values: { name: 'Alberto Hernandez' }, props: { src: PICTURE } })

      await breakPicture(element)

      expect(element.querySelector('img')).toBeNull()
      expect(element.querySelector('span').textContent).toBe('AH')
    })
  })

  describe('#propsChanged', () => {
    test('a new picture after a broken one is shown', async () => {
      const name = 'Alberto Hernandez'
      const { element } = await mount(AvatarController, { values: { name }, props: { src: PICTURE } })
      await breakPicture(element)

      render(AvatarController.render({ values: { name }, props: { src: OTHER_PICTURE } }), element.parentElement)
      await nextTick()

      expect(element.querySelector('img').getAttribute('src')).toBe(OTHER_PICTURE)
    })
  })
})
