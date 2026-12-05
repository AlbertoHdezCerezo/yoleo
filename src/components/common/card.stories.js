import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { html } from '../../lib/ui_framework/index.js'
import Button from './button_controller.js'
import Card from './card_controller.js'
import CodeInput from './code_input_controller.js'
import Counter from './counter_controller.js'
import Eyebrow from './eyebrow_controller.js'
import Heading from './heading_controller.js'
import Text from './text_controller.js'

export default { title: 'Common/Card', parameters: { layout: 'fullscreen' } }

// Plain markup stands in for FormControl (#71) around the wizard's pairing code.

// Footer actions are small buttons.
const button = (label, variant = 'default') => Button.render({ variant, size: 'small', slots: { default: label } })

// Made-up content only.
const STORED = 'Your pairing and your settings are stored in this browser, and nowhere else.'
const SITES = 'arxiv.org, openreview.net and 2 more sites send their documents straight to the tablet.'

const paragraph = (text) => Text.render({ tag: 'p', slots: { default: text } })

/**
 * A card at the width of the popup's content, never wider than a narrow canvas.
 *
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const box = (content) => html`<div class="tw:w-80 tw:max-w-[calc(100vw-6rem)]">${content}</div>`

const plain = () => Card.render({ slots: { default: paragraph(STORED) } })

/**
 * The sheet's full card: rule, header with a count, body and footer.
 *
 * @param {object} [options] Card's render arguments on top of the example's
 * @returns {import('lit-html').TemplateResult}
 */
const full = (options = {}) => Card.render({
  rule: true,
  ...options,
  slots: {
    heading: 'Stored data',
    headerTrailing: Counter.render({ values: { count: 3 } }),
    default: paragraph(STORED),
    footer: html`${button('Export')}${button('Delete everything', 'danger')}`
  }
})

const padded = (padding, headingTag) => Card.render({
  padding,
  values: { headingTag },
  slots: { heading: 'Sites', default: paragraph(SITES) }
})

const paddings = (headingTag = 'h3') => examples(
  example('Condensed · 12px', box(padded('condensed', headingTag))),
  example('Normal · 16px, the default', box(padded('normal', headingTag))),
  example('Spacious · 24px, the wizard and the Manager', box(padded('spacious', headingTag))))

/**
 * The set-up wizard's step 2, as on PairW2 but without the shadow: a section
 * named by the step's h1, which sits in the body.
 *
 * @param {string} id the card's id, unique on the page
 * @returns {import('lit-html').TemplateResult}
 */
const wizard = (id) => Card.render({
  id,
  tag: 'section',
  padding: 'spacious',
  aria: { labelledby: `${id}-title` },
  slots: {
    default: html`
      ${Heading.render({
        id: `${id}-title`,
        tag: 'h1',
        size: 'medium',
        slots: { default: html`${Eyebrow.render({ classes: 'tw:block tw:mb-2', slots: { default: 'Step 2 of 4' } })} Enter the pairing code` }
      })}
      ${paragraph('Open my.remarkable.com on any device, get a one-time code and type it here.')}
      <div class="tw:flex tw:flex-col tw:gap-2">
        <label for=${`${id}-code`} class="tw:text-sm tw:font-semibold">Pairing code</label>
        ${CodeInput.render({ values: { inputId: `${id}-code` } })}
      </div>`,
    footer: html`${button('Back')}${button('Connect', 'primary')}`
  }
})

const SAVED_SITES = [
  { site: 'arxiv.org', count: 12 },
  { site: 'openreview.net', count: 4 },
  { site: 'aclanthology.org', count: 2 }
]

const list = (headingTag = 'h3') => html`
  <ul class="tw:m-0 tw:flex tw:list-none tw:flex-col tw:gap-3 tw:p-0">
    ${SAVED_SITES.map(({ site, count }) => Card.render({
      tag: 'li',
      padding: 'condensed',
      values: { headingTag },
      slots: {
        heading: site,
        headerTrailing: Counter.render({ values: { count, srText: `${count} documents` } }),
        default: Text.render({ tone: 'muted', size: 'small', slots: { default: 'Sent to /YoLeo/Papers' } })
      }
    }))}
  </ul>`

// Cards in the Overview are plain divs, so the light and dark copies are not two landmarks with one name.
const overview = () => html`
  ${group('Default', box(plain()))}
  ${group('Rule, header, trailing item and footer', box(full({ values: { headingTag: 'h4' } })))}
  ${group('Paddings', paddings('h4'))}`

export const Overview = {
  render: () => showcase(section({
    title: 'Card',
    description: 'A container for what belongs to one thing: an optional header, a body and an optional footer for actions, ' +
      'inside a 1px gray line. Never clickable, so no ink edge and no shadow.'
  }, appearances(overview)))
}

export const Playground = playground(Card, {
  args: { slots: { heading: 'Stored data', default: STORED, footer: 'Footer actions' } },
  frame: (card) => box(card)
})

export const Default = {
  render: () => showcase(section({
    title: 'Default',
    description: 'A div with the body alone: no header, no footer. The body stacks its content with the padding\'s gap.'
  }, examples(
    example('Body only', box(plain())),
    example('Body with two paragraphs', box(Card.render({ slots: { default: html`${paragraph(STORED)}${paragraph(SITES)}` } }))))))
}

export const WithHeaderAndFooter = {
  name: 'With header, trailing item and footer',
  render: () => showcase(section({
    title: 'With header, trailing item and footer',
    description: 'The heading (h3 by default) opens a header, which may hold one trailing item on the right. The footer holds ' +
      'actions over a gray line, right-aligned, the safe one first. The rule adds a 2px ink top edge.'
  }, examples(
    example('Heading', box(Card.render({ slots: { heading: 'Stored data', default: paragraph(STORED) } }))),
    example('Heading and a count', box(Card.render({
      slots: { heading: 'Sites', headerTrailing: Counter.render({ values: { count: 4 } }), default: paragraph(SITES) }
    }))),
    example('Footer, no header', box(Card.render({ slots: { default: paragraph(STORED), footer: button('Export') } }))),
    example('All, with the rule · a section named by its heading', box(full({ tag: 'section' }))))))
}

export const Padding = {
  render: () => showcase(section({
    title: 'Padding',
    description: 'One padding for header, body and footer, so their edges line up. Spacious for the set-up wizard and the Manager page.'
  }, paddings()))
}

export const SetUpWizard = {
  name: 'The set-up wizard card',
  render: () => showcase(section({
    title: 'The set-up wizard card',
    description: 'One spacious section per step, named by the step\'s h1 in the body, with Back and Connect in the footer. ' +
      'As on PairW2, but with the gray line of a container and no shadow.'
  }, column(example('PairW2 · spacious section', html`<div class="tw:w-[480px] tw:max-w-[calc(100vw-6rem)]">${wizard('setup-step')}</div>`))))
}

export const InAList = {
  name: 'In a list',
  render: () => showcase(section({
    title: 'In a list',
    description: 'li cards in a ul, so a list of cards adds no landmarks. Condensed, each named by its heading.'
  }, column(example('Saved sites · condensed li cards', box(list())))))
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every part and padding on a dark page. Colours are theme tokens, so the card follows the appearance.'
  },
  group('Rule, header, trailing item and footer', box(full({ values: { headingTag: 'h4' } }))),
  group('Paddings', paddings('h4')),
  group('In a list', box(list('h4'))),
  group('The set-up wizard card', html`<div class="tw:w-[480px] tw:max-w-[calc(100vw-6rem)]">${wizard('setup-step-dark')}</div>`)))
}
