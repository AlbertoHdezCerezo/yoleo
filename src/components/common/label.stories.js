import { html, nothing, render } from 'lit-html'
import { repeat } from 'lit-html/directives/repeat.js'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { LabelController } from './label_controller.js'

export default { title: 'Common/Label', parameters: { layout: 'fullscreen' } }

/** @returns {{ values: { name: string } }} a visual slot's Icon options */
const icon = name => ({ values: { name } })

// Plain buttons stand in for Button (#37): the view's Filter button and "Clear filters".
const FILTER_BUTTON = 'tw:inline-flex tw:h-7 tw:items-center tw:border tw:border-edge tw:bg-surface tw:px-2.5 tw:font-ui ' +
  'tw:text-xs tw:font-semibold tw:text-ink tw:cursor-pointer tw:focus-visible:outline-2 tw:focus-visible:outline-ink'
const CLEAR_BUTTON = 'tw:border-0 tw:bg-transparent tw:p-0 tw:font-ui tw:text-xs tw:font-semibold tw:text-ink ' +
  'tw:underline tw:cursor-pointer tw:focus-visible:outline-2 tw:focus-visible:outline-ink'

/**
 * Filters in use above a list, as on Dp07 and Nm05: the Filter button, a token per filter in a list, 8px apart,
 * and "Clear filters", with the view that owns the filters stood in for. It removes the filter a token asks to
 * remove, renders again, and moves focus on, as Label can't: to the next token's remove button (the previous one
 * when it was the last), or to the Filter button when none is left.
 *
 * @param {{ id: string, filters: string[], size?: string, variant?: string }} options
 * @returns {HTMLDivElement}
 */
const filterBar = ({ id, filters, size = 'small', variant = 'default' }) => {
  const container = document.createElement('div')
  container.className = 'tw:contents'
  const filterButton = () => container.querySelector(`#${id}-filter`)
  const removeButtons = () => [...container.querySelectorAll('li button')]

  const draw = shown => render(html`
    <div class="tw:flex tw:flex-wrap tw:items-center tw:gap-2"
      @yo-common--label:remove=${({ target }) => remove(shown, target.closest('li').dataset.filter)}>
      <button type="button" id=${`${id}-filter`} class=${FILTER_BUTTON}>Filter</button>
      <ul class="tw:m-0 tw:flex tw:list-none tw:flex-wrap tw:gap-2 tw:p-0" aria-label="Filters in use">
        ${repeat(shown, filter => filter, filter => html`
          <li data-filter=${filter}>${LabelController.render({
            size,
            variant,
            values: { removeLabel: `Remove filter: ${filter}` },
            slots: { default: filter }
          })}</li>`)}
      </ul>
      ${shown.length > 0 ? html`<button type="button" class=${CLEAR_BUTTON} @click=${clear}>Clear filters</button>` : nothing}
    </div>`, container)

  const remove = (shown, filter) => {
    const index = shown.indexOf(filter)
    const rest = shown.filter(other => other !== filter)
    draw(rest)
    const next = removeButtons()[Math.min(index, rest.length - 1)]
    ;(next ?? filterButton()).focus()
  }
  const clear = () => {
    draw([])
    filterButton().focus()
  }

  draw(filters)
  return container
}

const variants = () => examples(
  example('Default · a format', LabelController.render({ slots: { default: 'PDF' } })),
  example('Emphasis', LabelController.render({ variant: 'emphasis', slots: { default: 'Default configuration' } })),
  example('Pending · waiting', LabelController.render({ variant: 'pending', slots: { default: 'Queued' } })),
  example('Success', LabelController.render({ variant: 'success', slots: { default: 'Paired', leadingVisual: icon('check') } })),
  example('Attention', LabelController.render({ variant: 'attention', slots: { default: 'Sent before', leadingVisual: icon('alert') } })),
  example('Danger', LabelController.render({ variant: 'danger', slots: { default: 'Revoked', leadingVisual: icon('no-access') } })))

const solid = () => examples(
  example('Emphasis · solid', LabelController.render({ variant: 'emphasis', solid: true, slots: { default: 'New' } })),
  example('Success · solid', LabelController.render({ variant: 'success', solid: true, slots: { default: 'Succeeded', leadingVisual: icon('check') } })),
  example('Attention · solid', LabelController.render({ variant: 'attention', solid: true, slots: { default: 'Interrupted', leadingVisual: icon('pulse') } })),
  example('Danger · solid', LabelController.render({ variant: 'danger', solid: true, slots: { default: 'Failed', leadingVisual: icon('no-access') } })))

const sizes = () => html`
  ${examples(
    example('Small · 18px', LabelController.render({ size: 'small', slots: { default: 'EPUB' } })),
    example('Medium · 22px', LabelController.render({ slots: { default: 'EPUB' } })),
    example('Large · 26px', LabelController.render({ size: 'large', slots: { default: 'EPUB' } })))}
  ${examples(
    example('Small, with an icon', LabelController.render({ size: 'small', variant: 'success', slots: { default: 'Succeeded', leadingVisual: icon('check') } })),
    example('Medium, with an icon', LabelController.render({ variant: 'success', slots: { default: 'Succeeded', leadingVisual: icon('check') } })),
    example('Large, with an icon', LabelController.render({ size: 'large', variant: 'success', slots: { default: 'Succeeded', leadingVisual: icon('check') } })))}`

const visuals = () => examples(
  example('Leading · a place', LabelController.render({ slots: { default: '/YoLeo/Papers', leadingVisual: icon('folder') } })),
  example('Trailing · a site', LabelController.render({ slots: { default: 'arxiv.org', trailingVisual: icon('external') } })),
  example('Leading · a state', LabelController.render({ variant: 'attention', slots: { default: 'Nearing 50 days', leadingVisual: icon('alert') } })))

const tokens = appearance => examples(
  example('Filters in use · small, default', filterBar({ id: `tokens-${appearance}`, filters: ['Failed', 'arxiv.org', 'Last 7 days'] })))

// From the sheet's state labels: what StateLabel will pass for each state.
const states = () => examples(
  example('Queued · pending', LabelController.render({ variant: 'pending', slots: { default: 'Queued', leadingVisual: icon('square') } })),
  example('Sending · emphasis', LabelController.render({ variant: 'emphasis', slots: { default: 'Sending', leadingVisual: icon('upload') } })),
  example('Paused · default', LabelController.render({ slots: { default: 'Paused', leadingVisual: icon('pause') } })),
  example('Interrupted · attention', LabelController.render({ variant: 'attention', slots: { default: 'Interrupted', leadingVisual: icon('pulse') } })),
  example('Succeeded · success, solid', LabelController.render({ variant: 'success', solid: true, slots: { default: 'Succeeded', leadingVisual: icon('check') } })),
  example('Failed · danger, solid', LabelController.render({ variant: 'danger', solid: true, slots: { default: 'Failed', leadingVisual: icon('no-access') } })),
  example('Nearing 50 days · attention', LabelController.render({ variant: 'attention', slots: { default: 'Nearing 50 days', leadingVisual: icon('alert') } })))

export const Overview = {
  render: () => showcase(section({
    title: 'Label',
    description: 'A small box that names a quality of something: its format, its state, a filter in use. ' +
      'Never clickable, so never a shadow. Tints say "needs a look", solid fills say "this is final", ' +
      'a dashed edge says "waiting". With a remove button it is a token.'
  }, appearances(appearance => html`
    ${group('Variants', variants())}
    ${group('Solid', solid())}
    ${group('Sizes', sizes())}
    ${group('Leading and trailing visuals', visuals())}
    ${group('Tokens', tokens(appearance))}`)))
}

export const Playground = playground(LabelController, {
  args: { variant: 'danger', slots: { default: 'Failed', leadingVisual: icon('no-access') } }
})

export const Variants = {
  render: () => showcase(section({
    title: 'Variants',
    description: 'Default (gray line, muted text) for formats and plain facts, emphasis (ink) for the one that matters, ' +
      'pending (dashed) for waiting. Success, attention and danger are for states only, always with a word and an icon.'
  }, appearances(variants)))
}

export const Solid = {
  render: () => showcase(section({
    title: 'Solid',
    description: 'A full fill for final states (Succeeded, Failed) and the one thing in a row that matters most. ' +
      'Only with emphasis or a state variant.'
  }, appearances(solid)))
}

export const Sizes = {
  render: () => showcase(section({
    title: 'Sizes',
    description: 'Small (18px) inside dense rows and for tokens, medium (22px, the default), large (26px). ' +
      'Icons stay 12px at every size.'
  }, appearances(sizes)))
}

export const LeadingAndTrailingVisuals = {
  render: () => showcase(section({
    title: 'Leading and trailing visuals',
    description: 'A 12px icon before the text names a place or repeats a state; one after it marks a site. ' +
      'Both are hidden from screen readers: the text carries the meaning.'
  }, appearances(visuals)))
}

export const Token = {
  render: () => showcase(
    section({
      title: 'Token',
      description: 'A filter in use, above a list: a small default label with a remove button named "Remove filter: …", ' +
        'in a list 8px apart, next to "Clear filters". Tab reaches each remove button; Enter or Space removes the filter, ' +
        'and the view moves focus to the next token (the previous one when it was the last), or to the Filter button when none is left.'
    }, examples(example('Filters in use · small, default', filterBar({ id: 'token', filters: ['Failed', 'arxiv.org', 'Last 7 days'] })))),
    section({
      title: 'On the sheet',
      description: 'The sheet draws the token large and emphasis; the agreed screens use small and default. Shown once for comparison.'
    }, examples(example('Large, emphasis', filterBar({ id: 'token-sheet', filters: ['Failed'], size: 'large', variant: 'emphasis' }))))),
  play: async ({ canvasElement }) => {
    const bar = canvasElement.querySelector('ul')
    const tokensLeft = () => [...bar.querySelectorAll('li')].map(item => item.dataset.filter)

    await userEvent.tab()
    await userEvent.tab()
    await expect(bar.querySelector('[data-filter="Failed"] button')).toHaveFocus()

    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(tokensLeft()).toEqual(['arxiv.org', 'Last 7 days']))
    await expect(bar.querySelector('[data-filter="arxiv.org"] button')).toHaveFocus()
  }
}

export const WhatStateLabelWillPass = {
  name: 'What StateLabel will pass',
  render: () => showcase(section({
    title: 'What StateLabel will pass',
    description: 'StateLabel, which comes later with the views, picks the variant, the fill and the icon from a state name. ' +
      'A few of the sheet\'s states, as LabelController draws them.'
  }, appearances(states)))
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every variant, fill, size and token on a dark page. Colours are theme tokens, so labels follow the appearance.'
  }, group('Variants', variants()), group('Solid', solid()), group('Sizes', sizes()),
  group('Leading and trailing visuals', visuals()), group('Tokens', tokens('dark')), group('States', states())))
}
