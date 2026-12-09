import { playground } from '../../../.storybook/playground.js'
import { appearances, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { html } from '../../lib/ui_framework/index.js'
import { AvatarController } from './avatar_controller.js'
import { IconController } from './icon_controller.js'

export default { title: 'Common/Avatar', parameters: { layout: 'fullscreen' } }

// Plain markup stands in for the popup's rail and the Manager's top bar: neither has a component ticket yet.

const NAME = 'Alberto Hernandez'

// A made-up 64px portrait (a head and shoulders) as a data: URL, so no story loads an image from the network.
// PNG, because the src allowlist accepts no SVG data: URLs.
const PICTURE = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAzUlEQVR42u3Y0Q3CMAxF0bcR/7AB' +
  'YgZmYwxWYCu6QMGt3dpxruQB7pEiJY4+79fQIwAAAAAAAAAAAAAAVud5v44HWKLXpjrgR/pBDJ1fH2tQSn2gQVn1UQYAjvoQAwAAyQBnvd/AEQIA' +
  'gJu4A2D412iHfaDDRtZhJ27yK8HHFgAAjQCX22MkwJJrmXIAY/cREmWlRzGUXu80KD3dyVCd+n0GlarfYVC1+q2GmQCn1W8yqGa93TAHIKXeaJgA' +
  'kFhvMQAoDkiv/2sAAMAJ+AKBlBRkN6FU5gAAAABJRU5ErkJggg=='
// Not an image at all, so the browser fails to load it and the avatar falls back to the initials.
const BROKEN_PICTURE = 'data:image/png;base64,AAAA'

const SIZES = [
  ['small', 'Small · 24px'],
  ['medium', 'Medium · 32px, the default'],
  ['mediumLarge', 'Medium large · 36px, the navigation\'s profile button'],
  ['large', 'Large · 56px'],
  ['xlarge', 'Extra large · 96px, in Literata']
]

const NAMES = [
  ['Alberto', 'One word'],
  ['Alberto Hernandez Cerezo', 'Three words: the first two count'],
  ['ana garcía', 'Written in lower case'],
  ['Élodie Ünal', 'Accented letters'],
  ['E\u0301lodie U\u0308nal', 'Letters with combining marks'],
  ['Νίκος Παπαδόπουλος', 'Greek'],
  ['山田太郎', 'Japanese, no spaces'],
  ['김민준', 'Korean, no spaces']
]

const sizes = () => examples(...SIZES.map(([size, label]) => example(label, AvatarController.render({ size, values: { name: NAME } }))))

const content = () => examples(
  example('Picture', AvatarController.render({ values: { name: NAME }, props: { src: PICTURE } })),
  example('Initials', AvatarController.render({ values: { name: NAME } })),
  example('Initials, ink', AvatarController.render({ variant: 'ink', values: { name: NAME } })),
  example('No name, no picture', AvatarController.render()),
  example('No name, no picture, ink', AvatarController.render({ variant: 'ink' })))

const names = () => examples(...NAMES.map(([name, label]) => example(`${label} · ${name}`, AvatarController.render({ size: 'large', values: { name } }))))

/**
 * The popup's rail as Dp01 draws it: 56px wide, the avatar at its top, then
 * a rule and the views' icons.
 *
 * @returns {import('lit-html').TemplateResult}
 */
const rail = () => html`
  <nav aria-label="YoLeo" class="tw:flex tw:h-64 tw:w-14 tw:flex-col tw:items-center tw:gap-2 tw:border tw:border-line tw:bg-surface tw:py-3">
    ${AvatarController.render({ values: { name: NAME } })}
    <span class="tw:my-1 tw:h-px tw:w-7 tw:bg-line"></span>
    ${['plus', 'list', 'file', 'bell'].map(name => html`
      <span class="tw:flex tw:h-10 tw:w-full tw:items-center tw:justify-center tw:text-ink-muted">${IconController.render({ values: { name } })}</span>`)}
  </nav>`

/**
 * The Manager's top bar as Dm01 draws it: the views on the left, the avatar
 * at the right end.
 *
 * @returns {import('lit-html').TemplateResult}
 */
const topBar = () => html`
  <nav aria-label="YoLeo Manager" class="tw:flex tw:h-14 tw:w-full tw:max-w-2xl tw:items-center tw:gap-3 tw:border tw:border-line tw:bg-surface tw:px-3 tw:text-sm tw:font-medium tw:md:gap-6 tw:md:px-6">
    <span class="tw:font-content tw:text-lg tw:font-semibold">YoLeo</span>
    <span>Downloads</span>
    <span class="tw:text-ink-muted">Documents</span>
    <span class="tw:ml-auto">${AvatarController.render({ values: { name: NAME } })}</span>
  </nav>`

export const Overview = {
  render: () => showcase(section({
    title: 'Avatar',
    description: 'The square, framed in ink, that stands for the user\'s profile: the picture they chose, otherwise ' +
      'the initials of their name, otherwise a plain figure. With a name, screen readers hear the name.'
  }, appearances(() => html`
    ${group('Sizes', sizes())}
    ${group('Content', content())}`)))
}

const playgroundStory = playground(AvatarController, {
  args: { name: NAME, picture: false },
  argTypes: {
    // set by the avatar itself when its picture fails to load
    pictureFailed: { table: { disable: true } },
    picture: { control: 'boolean', description: 'Pass a picture as the src prop', table: { category: 'Props' } }
  }
})
export const Playground = {
  ...playgroundStory,
  render: ({ picture, ...args }) => playgroundStory.render(picture ? { ...args, props: { src: PICTURE } } : args)
}

export const Sizes = {
  render: () => showcase(section({
    title: 'Sizes',
    description: 'Small (24px), medium (32px, the default, in the rail and the top bar), large (56px) and extra large ' +
      '(96px), which draws the initials in Literata.'
  }, appearances(sizes)))
}

export const Content = {
  render: () => showcase(section({
    title: 'Content',
    description: 'The picture fills the square. Without one, the first letters of the first two words of the name. ' +
      'Without a name either, the person figure, which screen readers skip. Ink inverts the fill.'
  }, appearances(content)))
}

export const InTheRail = {
  render: () => showcase(section({
    title: 'In the rail',
    description: 'At the top of the popup\'s and the side panel\'s 56px rail, medium, as on Dp01.'
  }, examples(example('Dp01 · the rail', rail()))))
}

export const InTheTopBar = {
  render: () => showcase(section({
    title: 'In the top bar',
    description: 'At the right end of the Manager\'s top bar, medium, as on Dm01.'
  }, examples(example('Dm01 · the top bar', topBar()))))
}

export const Names = {
  render: () => showcase(section({
    title: 'Names',
    description: 'Initials come from any name: one or more words, any case, accents and combining marks, ' +
      'any script, with or without spaces. A letter is never cut in half.'
  }, names()))
}

export const BrokenPicture = {
  render: () => showcase(section({
    title: 'Broken picture',
    description: 'A picture that fails to load falls back to the initials, or to the figure when there is no name.'
  }, examples(
    example('Broken, with a name', AvatarController.render({ size: 'large', values: { name: NAME }, props: { src: BROKEN_PICTURE } })),
    example('Broken, no name', AvatarController.render({ size: 'large', props: { src: BROKEN_PICTURE } })))))
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every size and content on a dark page. Colours are theme tokens, so the avatar follows the appearance.'
  }, group('Sizes', sizes()), group('Content', content()), group('In use', examples(
    example('The rail', rail()),
    example('The top bar', topBar())))))
}
