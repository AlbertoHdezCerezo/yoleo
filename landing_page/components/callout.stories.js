import { playground } from '../../.storybook/playground.js'
import { appearances, column, example, group, section, showcase } from '../../.storybook/showcase.js'
import { html } from '../../src/lib/ui_framework/index.js'
import { TextComponent } from '../../src/lib/ui_framework/components/text_component.js'
import { CalloutComponent } from './callout_component.js'

export default { title: 'Webpage/Callout', parameters: { layout: 'fullscreen' } }

// The guided demo's steps, from the website's hero (#392).
const MARK = {
  step: 'Step 1 of 5',
  title: 'YoLeo marks the document',
  default: 'A small square appears beside every link to a PDF or EPUB. Point at the link and it grows into YoLeo\'s Y.',
  action: { slots: { default: 'Click the mark', trailingVisual: { values: { name: 'arrow-right' } } } }
}
const CARD = {
  step: 'Step 2 of 5',
  title: 'The card opens where you read',
  default: 'YoLeo reads the document first: its title, size and pages.',
  action: { slots: { default: 'Next', trailingVisual: { values: { name: 'arrow-right' } } } }
}
const ON_REMARKABLE = {
  step: 'Step 5 of 5',
  title: 'It is on your reMarkable',
  default: 'A few seconds later it is in /YoLeo/Papers, ready for your pen.',
  action: {
    tag: 'a',
    attributes: { href: '#install' },
    slots: { default: 'Get YoLeo', leadingVisual: { values: { name: 'download' } } }
  }
}

/**
 * What a callout points at: a stand-in for a part of the demo's browser window.
 *
 * @param {string} words
 * @returns {import('lit-html').TemplateResult}
 */
const target = words => html`
  <div class="tw:box-border tw:flex tw:h-14 tw:min-w-0 tw:items-center tw:border tw:border-edge tw:bg-surface tw:px-3 tw:md:max-w-56 tw:md:flex-1">
    ${TextComponent.render({ font: 'ui', truncate: 'oneLine', slots: { default: words } })}
  </div>`

/**
 * The target and its callout as the demo places them: side by side from md, the arrow facing the target 20px
 * down, the target giving way on a narrow panel; under it, pointing up, with the `up` arrow and on phones.
 *
 * @param {unknown} callout what Callout.render() returns
 * @param {{ arrow?: 'left' | 'right' | 'up', words?: string }} [options]
 * @returns {import('lit-html').TemplateResult}
 */
const beside = (callout, { arrow = 'left', words = 'A link to a PDF' } = {}) => {
  if (arrow === 'up') return html`<div class="tw:flex tw:w-full tw:max-w-80 tw:flex-col tw:gap-4 tw:[&>:first-child]:flex-none">${target(words)}${callout}</div>`
  return arrow === 'right'
    ? html`<div class="tw:flex tw:w-full tw:max-w-80 tw:flex-col tw:gap-4 tw:md:w-full tw:md:max-w-none tw:md:[&>[role=group]]:shrink-0 tw:md:flex-row-reverse tw:md:items-start">
      ${target(words)}${callout}</div>`
    : html`<div class="tw:flex tw:w-full tw:max-w-80 tw:flex-col tw:gap-4 tw:md:w-full tw:md:max-w-none tw:md:[&>[role=group]]:shrink-0 tw:md:flex-row tw:md:items-start">
      ${target(words)}${callout}</div>`
}

const PHONES = 'Below 768px it sits under its target, full width, and the arrow points up.'

// Ids take a suffix, since Overview shows a panel per appearance on the same page.
const arrows = idSuffix => column(
  example('Left · the target is to its left', beside(CalloutComponent.render({ id: `callout-left-${idSuffix}`, slots: CARD }))),
  example('Right · the target is to its right', beside(
    CalloutComponent.render({ id: `callout-right-${idSuffix}`, arrow: 'right', slots: ON_REMARKABLE }),
    { arrow: 'right', words: 'Your reMarkable' })),
  example('Up · the target is above it', beside(
    CalloutComponent.render({ id: `callout-up-${idSuffix}`, arrow: 'up', slots: MARK }),
    { arrow: 'up' })))

export const Overview = {
  render: () => showcase(section({
    title: 'Callout',
    description: 'A bubble in ink that points at part of the page and explains one step of a guided tour: the step ' +
      'count, a title, a line of text and a Button that moves on. The caller places it beside its target. ' + PHONES
  }, appearances(appearance => group('Arrows', arrows(appearance)))))
}

export const Playground = playground(CalloutComponent, {
  args: { id: 'playground-callout', slots: CARD },
  frame: (callout, { arrow }) => beside(callout, { arrow })
})

export const Arrows = {
  render: () => showcase(section({
    title: 'Arrows',
    description: `The side the arrow sits on, facing the target: on the left or right 20px from the top, or on top 20px from the left. ${PHONES}`
  }, arrows('story')))
}

export const Actions = {
  render: () => showcase(section({
    title: 'Actions',
    description: 'A Button that moves the tour on, or, on the last step, a Button as a link to somewhere else. ' +
      'It is in the Tab order like any control. A callout that only explains leaves it out.'
  }, column(
    example('A button', beside(CalloutComponent.render({ id: 'callout-button', slots: MARK }))),
    example('A link that looks like a button', beside(CalloutComponent.render({ id: 'callout-link', slots: ON_REMARKABLE }))),
    example('No action, no step count', beside(CalloutComponent.render({
      id: 'callout-plain',
      slots: { title: 'The card opens where you read', default: 'YoLeo reads the document first: its title, size and pages.' }
    }))))))
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'The arrows on a dark page: paper fill and ink words, from the theme tokens.'
  }, arrows('dark')))
}
