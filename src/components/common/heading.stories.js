import { html } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { EyebrowController } from './eyebrow_controller.js'
import { HeadingController } from './heading_controller.js'

export default { title: 'Common/Heading', parameters: { layout: 'fullscreen' } }

// The sheet's sizes, with the size, line height and weight it gives each.
const SIZES = [
  ['display', '36/40 · 600', 'Your documents'],
  ['large', '30/36 · 600', 'Downloads'],
  ['medium', '24/32 · 500', 'Attention Is All You Need'],
  ['small', '20/28 · 500', 'Site configuration for arxiv.org'],
  ['xsmall', '16/22 · 600', 'The Pragmatic Programmer, chapter 3']
]
const LONG_TITLES = [
  ['English', 'Site configuration for proceedings.mlr.press'],
  ['German', 'Website-Konfiguration für proceedings.mlr.press'],
  ['French', 'Configuration du site proceedings.mlr.press'],
  ['Spanish', 'Configuración del sitio proceedings.mlr.press']
]

const sizes = () => column(SIZES.map(([size, measures, title]) =>
  example(`${size} · ${measures}`, HeadingController.render({ size, slots: { default: title } }))))

const folder = { values: { name: 'folder' } }

// Each size scales its icon to the title and lines it up with the first line.
const sizesWithIcons = () => column(SIZES.map(([size, , title]) =>
  example(`${size} · leading icon`, HeadingController.render({ size, slots: { default: title, leadingVisual: folder } }))))

const leadingAndTrailing = () => examples(
  example('Leading · folder', HeadingController.render({ size: 'small', slots: { default: 'Papers', leadingVisual: folder } })),
  example('Trailing · external', HeadingController.render({ size: 'small', slots: { default: 'arxiv.org', trailingVisual: { values: { name: 'external' } } } })),
  example('Both', HeadingController.render({
    size: 'small',
    slots: { default: 'Your reMarkable', leadingVisual: { values: { name: 'tablet' } }, trailingVisual: { values: { name: 'check', label: 'Paired' } } }
  })))

export const Overview = {
  render: () => showcase(
    section({
      title: 'Heading',
      description: 'A title in Literata, in five sizes. The level (h1–h6) follows the page’s outline; the size only the look.'
    }, appearances(() => html`${group('Sizes', sizes())}${group('With icons', leadingAndTrailing())}`)))
}

export const Playground = playground(HeadingController, { args: { slots: { default: 'Attention Is All You Need', leadingVisual: { values: { name: 'file' } } } } })

export const Sizes = {
  render: () => showcase(
    section({ title: 'Sizes', description: 'Display and large semibold with tighter tracking, medium and small medium weight, xsmall semibold.' }, sizes()))
}

export const LevelAndSizeApart = {
  render: () => showcase(
    section({
      title: 'Level and size apart',
      description: 'The level comes from the outline and never skips one; the size from how much the title should stand out.'
    }, column([
      example('h1 · small', HeadingController.render({ tag: 'h1', size: 'small', slots: { default: 'Settings' } })),
      example('h2 · medium', HeadingController.render({ slots: { default: 'Site configurations' } })),
      example('h3 · large', HeadingController.render({ tag: 'h3', size: 'large', slots: { default: 'arxiv.org' } }))
    ])))
}

export const WithAKicker = {
  render: () => showcase(
    section({
      title: 'With a kicker',
      description: 'An EyebrowController inside the heading, as Primer advises, so the heading reads in one piece.'
    }, example('h1 · large, with an Eyebrow', HeadingController.render({
      tag: 'h1',
      size: 'large',
      slots: { default: html`${EyebrowController.render({ classes: 'tw:block tw:mb-2', slots: { default: 'Step 2 of 4 · Pairing code' } })} Connect YoLeo to your reMarkable` }
    }))))
}

export const LongTitlesInFourLanguages = {
  render: () => showcase(
    section({ title: 'Long titles in four languages', description: 'Titles wrap; they are never cut.' },
      examples(...LONG_TITLES.map(([language, title]) =>
        example(`${language} · small`, html`<div class="tw:w-64">${HeadingController.render({ size: 'small', slots: { default: title } })}</div>`)))))
}

export const WithIcons = {
  render: () => showcase(
    section({
      title: 'Leading and trailing icons',
      description: 'An Icon before or after the title. Decorative unless it has a label, which is then part of the heading’s name.'
    }, leadingAndTrailing()),
    section({ title: 'Sizes', description: 'The icon grows with the title: 32, 28, 24, 20 and 16px.' }, sizesWithIcons()),
    section({ title: 'A long title', description: 'The title wraps beside the icon, never under it.' },
      example('small · leading icon, 256px wide', html`<div class="tw:w-64">${HeadingController.render({
        size: 'small',
        slots: { default: 'Website-Konfiguration für proceedings.mlr.press', leadingVisual: { values: { name: 'globe' } } }
      })}</div>`)))
}
