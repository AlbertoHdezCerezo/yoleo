import { html } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { CounterController } from './counter_controller.js'
import { IconController } from './icon_controller.js'

export default { title: 'Common/Counter', parameters: { layout: 'fullscreen' } }

// Plain markup stands in for Eyebrow (#44), Tooltip (#38) and Button (#37)
// in the section heading, the rail button's name and the ink button.

// The "4" is a badge, not the rail button's label: the name comes from the
// tooltip, and screen readers get the count through aria-describedby.
const RAIL_A11Y = { a11y: { config: { rules: [{ id: 'label-content-name-mismatch', enabled: false }] } } }

// Inverse is for a count inside a primary button, so it is shown on ink.
const onInk = (counter) => html`
  <span class="tw:inline-flex tw:h-9 tw:items-center tw:gap-2 tw:bg-ink tw:px-3 tw:text-sm tw:text-on-ink">Filter ${counter}</span>`

// As on Cp01: an eyebrow at the start of the heading, the count at its end.
const sectionHeading = (count = 4) => html`
  <h4 class="tw:m-0 tw:flex tw:w-64 tw:items-center tw:gap-2">
    <span class="tw:text-xs tw:font-semibold tw:uppercase tw:tracking-wide tw:text-ink-muted">Sites</span>
    ${CounterController.render({ classes: 'tw:ml-auto', values: { count } })}
  </h4>`

// An icon-only rail item: the button's name replaces its content, so it
// points aria-describedby at the counter, whose srText gives the words.
const railIcon = (id) => html`
  <button type="button" aria-label="Downloads" aria-describedby=${id}
    class="tw:relative tw:inline-flex tw:size-10 tw:items-center tw:justify-center tw:border tw:border-line tw:bg-surface tw:text-ink tw:focus-visible:outline-2 tw:focus-visible:outline-focus">
    ${IconController.render({ values: { name: 'download' } })}
    ${CounterController.render({
      id,
      variant: 'primary',
      size: 'small',
      classes: 'tw:absolute tw:-top-1.5 tw:-right-1.5',
      values: { count: 4, srText: '4 running' }
    })}
  </button>`

const variants = () => examples(
  example('Default', CounterController.render({ values: { count: 4 } })),
  example('Primary · needs attention', CounterController.render({ variant: 'primary', values: { count: 4 } })),
  example('Danger · failures', CounterController.render({ variant: 'danger', values: { count: 2 } })),
  example('Inverse · on a primary button', onInk(CounterController.render({ variant: 'inverse', values: { count: 3 } }))))

const sizes = () => examples(
  example('Small · 16px, badges on icons', CounterController.render({ size: 'small', values: { count: 4 } })),
  example('Medium · 20px, next to words', CounterController.render({ values: { count: 4 } })))

const capped = () => examples(
  example('0', CounterController.render({ values: { count: 0 } })),
  example('99', CounterController.render({ values: { count: 99 } })),
  example('100 shows 99+', CounterController.render({ values: { count: 100 } })),
  example('120, read as "120 unread"', CounterController.render({ values: { count: 120, srText: '120 unread' } })))

const inUse = (appearance) => examples(
  example('In a section heading', sectionHeading()),
  example('On a rail icon', railIcon(`rail-downloads-count-${appearance}`)))

export const Overview = {
  parameters: RAIL_A11Y,
  render: () => showcase(
    section({
      title: 'Counter',
      description: 'A small square box with a number: how much is waiting, or how many things a section holds. ' +
        'Always next to words that say what it counts.'
    }, appearances(appearance => html`
      ${group('Variants', variants())}
      ${group('Sizes', sizes())}
      ${group('Capped at 99+', capped())}
      ${group('In use', inUse(appearance))}`)))
}

export const Playground = playground(CounterController, {
  args: { count: 4 },
  frame: (counter, { variant }) => variant === 'inverse' ? onInk(counter) : counter
})

export const Variants = {
  render: () => showcase(section({
    title: 'Variants',
    description: 'Default next to words, primary (ink) for what needs attention, danger for failures next to a word ' +
      'that says so, and inverse for a count on a primary button.'
  }, appearances(variants)))
}

export const Sizes = {
  render: () => showcase(section({
    title: 'Sizes',
    description: 'Small (16px) for badges on icons, such as the rail. Medium (20px, the default) next to words and in buttons.'
  }, appearances(sizes)))
}

export const Capped = {
  render: () => showcase(section({
    title: 'Capped at 99+',
    description: 'Counts above 99 show as 99+, which screen readers read as "99 plus". ' +
      'Pass srText with the real number when it matters.'
  }, capped()))
}

export const InASectionHeading = {
  render: () => showcase(section({
    title: 'In a section heading',
    description: 'At the end of a heading, next to an eyebrow, as on Cp01. The heading then reads "Sites 4".'
  }, group('Counts', examples(
    example('4 sites', sectionHeading(4)),
    example('120 sites', sectionHeading(120))))))
}

export const OnARailIcon = {
  parameters: RAIL_A11Y,
  render: () => showcase(section({
    title: 'On a rail icon',
    description: 'Small and primary on the icon\'s corner. The button is named "Downloads"; it points ' +
      'aria-describedby at the counter, so screen readers hear "Downloads, 4 running".'
  }, examples(example('Downloads, 4 running', railIcon('rail-downloads-count')))))
}

export const Dark = {
  parameters: RAIL_A11Y,
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every variant, size and use on a dark page. Colours are theme tokens, so the counter follows the appearance.'
  }, group('Variants', variants()), group('Sizes', sizes()), group('Capped at 99+', capped()), group('In use', inUse('dark'))))
}
