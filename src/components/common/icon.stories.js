import { html } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { IconController } from './icon_controller.js'
import { icons } from './icons.js'

export default { title: 'Common/Icon', parameters: { layout: 'fullscreen' } }

// Class names are written out in full so Tailwind's content scanner
// generates each of them.
const TONES = [
  ['Ink', 'tw:text-ink'],
  ['Muted', 'tw:text-ink-muted'],
  ['Success', 'tw:text-success'],
  ['Attention', 'tw:text-attention'],
  ['Danger', 'tw:text-danger']
]

const NAMES = Object.keys(icons)

/**
 * Hides the gallery's icons whose name doesn't contain what was typed, and
 * says so when none does.
 *
 * @param {InputEvent} event
 */
const filterByName = ({ target }) => {
  const query = target.value.trim().toLowerCase()
  const gallery = target.closest('[data-gallery]')
  gallery.querySelectorAll('[data-icon]').forEach(item => {
    item.hidden = !item.dataset.icon.includes(query)
  })
  gallery.querySelector('[data-no-match]').hidden = NAMES.some(name => name.includes(query))
}

/** @returns {import('lit-html').TemplateResult} every icon of the set, at 16px and 12px, with its name */
const grid = () => html`
  <ul class="tw:m-0 tw:grid tw:list-none tw:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] tw:gap-2 tw:p-0">
    ${NAMES.map(name => html`
      <li data-icon=${name} class="tw:flex tw:items-center tw:gap-3 tw:border tw:border-line tw:bg-surface tw:p-3">
        ${IconController.render({ values: { name } })}
        ${IconController.render({ size: 'small', values: { name } })}
        <code class="tw:text-xs">${name}</code>
      </li>`)}
  </ul>`

export const Overview = {
  render: () => showcase(section({
    title: 'Icon',
    description: `One of YoLeo's ${NAMES.length} icons, drawn in the text colour. Decorative by default; an icon that means something on its own gets a label.`
  }, appearances(() => html`
    ${group('Sizes', examples(
      example('Medium · 16px', IconController.render({ values: { name: 'download' } })),
      example('Small · 12px', IconController.render({ size: 'small', values: { name: 'download' } })),
      example('Large · 20px', IconController.render({ size: 'large', values: { name: 'download' } }))))}
    ${group('In use', examples(
      example('Next to its word', html`<span class="tw:flex tw:items-center tw:gap-2 tw:text-sm">${IconController.render({ values: { name: 'check' } })} Downloaded</span>`),
      example('In danger text', html`<span class="tw:flex tw:items-center tw:gap-2 tw:text-sm tw:text-danger">${IconController.render({ values: { name: 'alert' } })} Failed</span>`),
      example('On its own, labelled "Warning"', IconController.render({ values: { name: 'alert', label: 'Warning' } }))))}`)))
}

// The name is free text in the definition (a rule limits it), so the
// story offers the set as a list instead.
export const Playground = playground(IconController, { args: { name: 'download' }, argTypes: { name: { control: 'select', options: NAMES } } })

export const AllIcons = {
  render: () => showcase(html`
    <div data-gallery class="tw:flex tw:flex-col tw:gap-4">
      ${section({
        title: 'All icons',
        description: 'Every icon of the set at 16px and 12px, in light and dark, with the name to pass when rendering it.'
      },
      html`
        <label class="tw:flex tw:max-w-xs tw:flex-col tw:gap-1 tw:text-sm">
          Find an icon by name
          <input type="search" class="tw:border tw:border-edge tw:bg-surface tw:px-2 tw:py-1 tw:text-ink" @input=${filterByName}>
        </label>
        <p data-no-match hidden class="tw:m-0 tw:text-sm tw:text-ink-muted">No icon matches that name.</p>`,
      appearances(grid))}
    </div>`)
}

export const Sizes = {
  render: () => showcase(section({
    title: 'Sizes',
    description: 'Medium next to body text; small inside small labels, with a thicker stroke, and large on the ' +
      'navigation rail, with a thinner one, so the line keeps its weight.'
  }, examples(
    example('Medium · 16px, 1.5px stroke', IconController.render({ values: { name: 'folder' } })),
    example('Small · 12px, 1.75px stroke', IconController.render({ size: 'small', values: { name: 'folder' } })),
    example('Large · 20px, 1.2px stroke', IconController.render({ size: 'large', values: { name: 'folder' } })))))
}

export const Colour = {
  render: () => showcase(section({
    title: 'Colour',
    description: 'An icon takes the text colour of where it sits. Colour never carries the meaning alone: a state pairs the shape with a word.'
  }, appearances(() => examples(...TONES.map(([tone, classes]) => example(classes, html`
    <span class="tw:flex tw:items-center tw:gap-2 tw:text-sm ${classes}">${IconController.render({ values: { name: 'alert' } })} ${tone}</span>`))))))
}

export const Labelled = {
  render: () => showcase(section({
    title: 'Decorative and labelled',
    description: 'Next to a word, the icon is hidden from screen readers. Standing alone and meaning something, it gets a label and becomes an image with that name.'
  }, examples(
    example('Decorative, next to its word', html`<span class="tw:flex tw:items-center tw:gap-2 tw:text-sm">${IconController.render({ values: { name: 'check' } })} Downloaded</span>`),
    example('Labelled "Warning", on its own', IconController.render({ values: { name: 'alert', label: 'Warning' } })))))
}
