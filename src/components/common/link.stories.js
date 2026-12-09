import { html } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { HeadingController } from './heading_controller.js'
import { LinkController } from './link_controller.js'
import { TextController } from './text_controller.js'

export default { title: 'Common/Link', parameters: { layout: 'fullscreen' } }

const NEW_TAB = '(opens in a new tab)'
const ORIGINAL = 'https://arxiv.org/abs/1706.03762'
const LONG_ADDRESS = 'https://proceedings.example.org/2025/emnlp/volume-2/papers/sequence-transduction-without-recurrence-or-convolutions.pdf'

// :hover and :focus-visible can't be forced in a story, so those looks are
// drawn with the classes their variants turn on, switching off the ones
// they replace.
const HOVER = {
  default: { 'tw:decoration-1': false, 'tw:decoration-2': true },
  muted: { 'tw:text-ink-muted': false, 'tw:decoration-line': false, 'tw:decoration-1': false, 'tw:text-ink': true, 'tw:decoration-current': true, 'tw:decoration-2': true },
  action: { 'tw:no-underline': false, 'tw:underline': true, 'tw:decoration-1': false, 'tw:decoration-2': true },
  danger: { 'tw:decoration-1': false, 'tw:decoration-2': true }
}
const FOCUS = { 'tw:outline-2': true, 'tw:outline-offset-2': true, 'tw:outline-ink': true }

const link = (text, options = {}) => LinkController.render({ attributes: { href: '#' }, ...options, slots: { default: text, ...options.slots } })

const sentence = (content, options = {}) => TextController.render({ tag: 'p', ...options, classes: 'tw:max-w-xl', slots: { default: content } })

const back = () => link('All downloads', { variant: 'action', slots: { leadingVisual: { values: { name: 'chevron-left' } } } })
const forward = (classes) => link('Open Manager', { variant: 'action', classes, slots: { trailingVisual: { values: { name: 'arrow-right' } } } })
const externalAction = () => LinkController.render({
  variant: 'action',
  attributes: { href: 'https://my.remarkable.com' },
  values: { external: true, externalHint: NEW_TAB },
  slots: { default: 'my.remarkable.com', trailingVisual: { values: { name: 'external' } } }
})
const externalInContent = () => LinkController.render({
  attributes: { href: 'https://arxiv.org/abs/1706.03762' },
  values: { external: true, externalHint: NEW_TAB },
  slots: { default: 'original on arxiv.org' }
})

const withAddress = (text, href = ORIGINAL, options = {}) => LinkController.render({ ...options, attributes: { href }, values: { urlTooltip: true }, slots: { default: text, ...options.slots } })

const urlTooltips = () => column(
  example('In a sentence', sentence(html`YoLeo sent ${withAddress('the original link')} to /YoLeo/Papers.`)),
  example('Action link', withAddress('Open the original', ORIGINAL, { variant: 'action', slots: { trailingVisual: { values: { name: 'arrow-right' } } } })),
  example('A long address wraps', sentence(html`Downloaded from ${withAddress('the conference site', LONG_ADDRESS)}.`)))

// As on Cp01: a line of metadata, where the website and the folder also lead somewhere.
const metadata = () => TextController.render({
  tag: 'p',
  size: 'small',
  tone: 'muted',
  slots: { default: html`PDF · 2.2 MB · ${link('arxiv.org', { variant: 'muted' })} · ${link('/YoLeo/Papers', { variant: 'muted' })}` }
})

// As on PairP1: the set-up header, with its help link on the right.
const setUpHeader = (tag) => html`
  <div class="tw:flex tw:w-80 tw:max-w-full tw:items-baseline tw:justify-between tw:gap-4">
    ${HeadingController.render({ tag, size: 'small', slots: { default: 'Connect YoLeo' } })}
    ${link('Help with set-up', { variant: 'muted', classes: 'tw:font-ui tw:text-xs' })}
  </div>`

const variants = () => column(
  example('Default · in content', sentence(html`YoLeo sent the document to /YoLeo/Papers. You can ${link('change the folder for arxiv.org')}.`)),
  example('Muted · metadata', metadata()),
  example('Action · on its own', forward()),
  example('Danger · asks for confirmation next', link('Remove this device', { variant: 'danger' })))

const states = () => examples(
  example('Default · hover', link('open the original link', { classes: HOVER.default })),
  example('Muted · hover', link('/YoLeo/Papers', { variant: 'muted', classes: HOVER.muted })),
  example('Action · hover', forward(HOVER.action)),
  example('Danger · hover', link('Remove this device', { variant: 'danger', classes: HOVER.danger })),
  example('Focus', link('open the original link', { classes: FOCUS })))

const external = () => column(
  example('In a sentence', sentence(html`Read the ${externalInContent()} before sending.`)),
  example('Action, with the external icon', externalAction()))

const withIcons = () => examples(
  example('Leading · chevron-left, back', back()),
  example('Trailing · arrow-right, forward', forward()),
  example('Trailing · external, another website', externalAction()))

export const Overview = {
  render: () => showcase(section({
    title: 'Link',
    description: 'A link goes somewhere: another view, a website, the support email. In content it takes the font around it ' +
      'and is always underlined; action links stand alone in the interface font and underline on hover.'
  }, appearances(() => html`
    ${group('Variants', variants())}
    ${group('Hover and focus', states())}
    ${group('External', external())}
    ${group('Action links with icons', withIcons())}
    ${group('URL tooltip', urlTooltips())}`)))
}

export const Playground = playground(LinkController, {
  args: { attributes: { href: '#' }, externalHint: NEW_TAB, slots: { default: 'Change it in Configurations' } }
})

export const Default = {
  render: () => showcase(section({
    title: 'Default',
    description: 'Ink and underlined, in the font of the sentence around it, so it never depends on colour. ' +
      'The underline thickens on hover; focus draws a 2px ink outline 2px away.'
  }, column(
    example('In content text', sentence(html`YoLeo sent the document to /YoLeo/Papers. You can ${link('change the folder for arxiv.org')} or ${link('open the original link')}.`)),
    example('In interface text', sentence(html`48 MB; the limit is 20 MB. ${link('Change it in Configurations')}`, { font: 'ui' })),
    example('Hover', sentence(html`Hover: ${link('open the original link', { classes: HOVER.default })}`, { font: 'ui' })),
    example('Focus', sentence(html`Focus: ${link('open the original link', { classes: FOCUS })}`, { font: 'ui' })))))
}

export const Muted = {
  render: () => showcase(section({
    title: 'Muted',
    description: 'Quieter gray with a gray underline, ink with a full underline on hover. For metadata and header links; ' +
      'screen readers announce it like any link.'
  }, column(
    example('In a line of metadata', metadata()),
    example('In the set-up header', setUpHeader('h3')),
    example('Hover', link('/YoLeo/Papers', { variant: 'muted', classes: HOVER.muted })))))
}

export const Action = {
  render: () => showcase(section({
    title: 'Action',
    description: 'On its own, never inside a sentence: the interface font, semibold, underlined on hover only. ' +
      'The only variant that takes icons, an arrow for navigation.'
  }, examples(
    example('Leading icon', back()),
    example('Trailing icon', forward()),
    example('Text only', link('See all 12 notices', { variant: 'action' })),
    example('Hover', forward(HOVER.action)))))
}

export const External = {
  render: () => showcase(section({
    title: 'External',
    description: 'Another website opens in a new tab, and screen readers hear the caller\'s hint after the text: ' +
      '"my.remarkable.com (opens in a new tab)". An action link also shows the external icon.'
  }, external()))
}

export const UrlTooltip = {
  render: () => showcase(section({
    title: 'URL tooltip',
    description: 'When the text doesn\'t show where the link goes, urlTooltip shows the address on hover and keyboard focus, ' +
      'after a short wait. Screen readers hear it as the link\'s description. The first one is hovered.'
  }, urlTooltips())),
  play: async ({ canvasElement }) => {
    await userEvent.hover(canvasElement.querySelector('a'))
    await waitFor(() => expect(canvasElement.querySelector('[role="tooltip"]:popover-open')).not.toBeNull())
  }
}

export const Danger = {
  render: () => showcase(section({
    title: 'Danger',
    description: 'Only where what it opens still asks for confirmation (R4), so following it never destroys anything by itself.'
  }, examples(
    example('At rest', link('Remove this device', { variant: 'danger' })),
    example('Hover', link('Remove this device', { variant: 'danger', classes: HOVER.danger })))))
}

export const Support = {
  render: () => showcase(section({
    title: 'Support',
    description: 'The support email (SH-3) is a mailto: link, in the sentence that says what to write about.'
  }, column(example('mailto:', sentence(html`Something went wrong inside YoLeo. ${LinkController.render({
    attributes: { href: 'mailto:support@example.com' },
    slots: { default: 'Email support' }
  })} and tell us what you were doing.`, { font: 'ui' })))))
}

export const Focus = {
  render: () => showcase(section({
    title: 'Focus',
    description: 'Tab reaches every link, which shows a 2px ink outline 2px away from its text. The first one has been tabbed to.'
  }, examples(
    example('Default', link('open the original link')),
    example('Muted', link('/YoLeo/Papers', { variant: 'muted' })),
    example('Action', forward()),
    example('Danger', link('Remove this device', { variant: 'danger' }))))),
  play: async ({ canvasElement }) => {
    await userEvent.tab()
    await expect(canvasElement.querySelector('a')).toHaveFocus()
  }
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every variant, state and use on a dark page. The colours are theme tokens, so links follow the appearance.'
  }, group('Variants', variants()), group('Hover and focus', states()), group('External', external()),
  group('Action links with icons', withIcons()), group('URL tooltip', urlTooltips()), group('In the set-up header', setUpHeader('h4'))))
}
