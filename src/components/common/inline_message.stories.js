import { html, nothing, render } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { ButtonController } from './button_controller.js'
import { InlineMessageController } from './inline_message_controller.js'
import { LinkController } from './link_controller.js'

export default { title: 'Common/InlineMessage', parameters: { layout: 'fullscreen' } }

// Plain markup stands in for the labelled field that FormControl (#71) will wire to its message.

const NAME_MISSING = 'Give the document a name.'
const CODE_FAILED = 'This code didn’t work. Check the characters, or get a new code: each one works only once and expires.'

// Fits a phone-width panel; a little wider once there is room.
const WIDTH = 'tw:w-64 tw:sm:w-80'
const FIELD = 'tw:h-9 tw:border tw:bg-surface tw:px-3 tw:font-ui tw:text-sm tw:text-ink ' +
  'tw:focus-visible:outline-2 tw:focus-visible:outline-focus'

/**
 * A labelled text field with its message underneath, as Fn19 draws it: the field points
 * aria-describedby at the message and, while it is wrong, sets aria-invalid.
 *
 * @param {{ id: string, label: string, value?: string, message: object }} options message is InlineMessage's render() arguments
 * @returns {import('lit-html').TemplateResult}
 */
const field = ({ id, label, value = '', message }) => {
  const invalid = message.variant === 'danger'
  return html`
    <div class="tw:flex tw:flex-col tw:gap-1.5 ${WIDTH}">
      <label for=${id} class="tw:font-ui tw:text-sm tw:font-semibold tw:text-ink">${label}</label>
      <input id=${id} type="text" .value=${value} aria-invalid=${invalid ? 'true' : nothing}
        aria-describedby=${`${id}-message`} class="${FIELD} ${invalid ? 'tw:border-danger' : 'tw:border-edge'}">
      ${InlineMessageController.render({ ...message, id: `${id}-message` })}
    </div>`
}

// A link in a danger message takes its colour, and is underlined so it never relies on it.
const link = (words) => LinkController.render({ variant: 'danger', attributes: { href: '#edit-configuration' }, slots: { default: words } })

const variants = () => examples(
  example('Default · a note', InlineMessageController.render({ slots: { default: 'Keeps the page’s title unless you change it.' } })),
  example('Success · a confirmation', InlineMessageController.render({ variant: 'success', slots: { default: 'Saved' } })),
  example('Attention · a warning', InlineMessageController.render({ variant: 'attention', slots: { default: 'Sent before on 12 Nov to /YoLeo/Papers' } })),
  example('Danger · what is wrong', InlineMessageController.render({ variant: 'danger', slots: { default: NAME_MISSING } })))

// Ids take the appearance, since appearances() draws a panel for each on the same page.
const underAField = appearance => column(
  example('Danger · a required name left empty (Fn19)', field({
    id: `name-${appearance}`, label: 'Name', message: { variant: 'danger', slots: { default: NAME_MISSING } }
  })),
  example('Danger · not a web address (Fn10)', field({
    id: `address-${appearance}`,
    label: 'Web address',
    value: 'arxiv paper 2401',
    message: { variant: 'danger', slots: { default: 'This isn’t a web address. Paste a link that starts with https://.' } }
  })),
  example('Success · saved next to the field', field({
    id: `folder-${appearance}`, label: 'Folder', value: '/YoLeo/Papers', message: { variant: 'success', slots: { default: 'Saved' } }
  })))

const withALink = appearance => column(
  example('Danger · with a link (Cp05)', field({
    id: `site-${appearance}`,
    label: 'Site',
    value: 'arxiv.org',
    message: { variant: 'danger', slots: { default: html`arxiv.org already has a configuration. ${link('Edit it')} instead.` } }
  })))

const longText = () => column(
  example('English · wraps beside the icon', html`<div class=${WIDTH}>${InlineMessageController.render({
    variant: 'danger', tag: 'p', slots: { default: CODE_FAILED }
  })}</div>`),
  example('German · longer words', html`<div class=${WIDTH}>${InlineMessageController.render({
    variant: 'danger',
    tag: 'p',
    attributes: { lang: 'de' },
    slots: { default: 'Dieser Code hat nicht funktioniert. Prüfe die Zeichen oder hol dir einen neuen Code: Jeder funktioniert nur einmal und läuft ab.' }
  })}</div>`))

/**
 * The pairing screen after Connect failed (PairS2): focus stays on the button, so the message
 * is announced. Pressing Connect shows it; the click handler stands in for the pairing view.
 *
 * @param {string} id
 * @returns {HTMLDivElement}
 */
const pairing = (id) => {
  const container = document.createElement('div')
  container.className = 'tw:contents'
  const draw = failed => render(html`
    <div class="tw:flex tw:flex-col tw:items-start tw:gap-3 ${WIDTH}">
      <div class="tw:flex tw:w-full tw:flex-col tw:gap-1.5">
        <label for=${id} class="tw:font-ui tw:text-sm tw:font-semibold tw:text-ink">Pairing code</label>
        <input id=${id} type="text" value="ABCD EFGH" aria-invalid=${failed ? 'true' : nothing}
          aria-describedby=${failed ? `${id}-message` : nothing} class="${FIELD} ${failed ? 'tw:border-danger' : 'tw:border-edge'}">
        ${failed
          ? InlineMessageController.render({ variant: 'danger', id: `${id}-message`, values: { announce: true }, slots: { default: CODE_FAILED } })
          : nothing}
      </div>
      <div class="tw:contents" @click=${() => draw(true)}>
        ${ButtonController.render({ variant: 'primary', slots: { default: 'Connect' } })}
      </div>
    </div>`, container)
  draw(false)
  return container
}

export const Overview = {
  render: () => showcase(
    section({
      title: 'InlineMessage',
      description: 'A short line with an icon, next to what it is about: under a field, or in a row. ' +
        'It says in words what is wrong and what to do; the icon and the colour say what kind of message it is.'
    }, appearances(appearance => html`
      ${group('Variants', variants())}
      ${group('Under a field', column(example('Danger · a required name left empty (Fn19)', field({
        id: `overview-name-${appearance}`, label: 'Name', message: { variant: 'danger', slots: { default: NAME_MISSING } }
      }))))}`)))
}

export const Playground = playground(InlineMessageController, {
  args: { slots: { default: NAME_MISSING } }
})

export const Variants = {
  render: () => showcase(section({
    title: 'Variants',
    description: 'Default (muted, info) for a note, success (green, check) for a confirmation, attention (amber, alert) ' +
      'for a warning, and danger (red, no-access) for what is wrong, as in every validation error.'
  }, appearances(variants)))
}

export const UnderAField = {
  render: () => showcase(section({
    title: 'Under a field',
    description: 'Right under the field it is about. The field points aria-describedby at the message and sets ' +
      'aria-invalid while it is wrong, so screen readers read the message when the field gets focus.'
  }, appearances(underAField)))
}

export const WithALink = {
  render: () => showcase(section({
    title: 'With a link',
    description: 'The words may hold a link to what fixes the problem, as on Cp05. The link takes the message’s ' +
      'colour and is underlined, so it never relies on colour.'
  }, appearances(withALink)))
}

export const LongText = {
  render: () => showcase(section({
    title: 'Long text',
    description: 'One or two short sentences. Longer ones wrap beside the icon, which stays on the first line. ' +
      'As a paragraph (tag p) when it stands on its own line.'
  }, longText()))
}

export const Announced = {
  render: () => showcase(section({
    title: 'Announced',
    description: 'For a message that appears while focus is elsewhere. Press Connect: focus stays on the button, so ' +
      'the danger message is an alert, which screen readers announce when it appears. The others become a status.'
  }, column(example('After Connect failed (PairS2)', pairing('announced-code'))))),
  play: async ({ canvasElement }) => {
    const button = canvasElement.querySelector('button')
    await userEvent.click(button)

    await waitFor(() => expect(canvasElement.querySelector('[role="alert"]')).toHaveTextContent(CODE_FAILED))
    await expect(canvasElement.querySelector('input')).toHaveAttribute('aria-invalid', 'true')
    await expect(button).toHaveFocus()
  }
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every variant and use on a dark page. Colours are theme tokens, so the message follows the appearance.'
  }, group('Variants', variants()), group('Under a field', underAField('dark')),
  group('With a link', withALink('dark')), group('Long text', longText())))
}
