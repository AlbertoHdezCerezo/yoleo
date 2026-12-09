import { html, render } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { SpinnerController } from './spinner_controller.js'

export default { title: 'Common/Spinner', parameters: { layout: 'fullscreen' } }

/** A spinner followed by the words that say what is happening, as the sheet pairs them. */
const withWords = (words, args = {}) => html`
  <p class="tw:m-0 tw:inline-flex tw:items-center tw:gap-2 tw:text-sm">${SpinnerController.render(args)}<span>${words}</span></p>`

const alone = () => SpinnerController.render({ size: 'large', values: { srText: 'Loading your documents' } })

export const Overview = {
  render: () => showcase(
    section({
      title: 'Spinner',
      description: 'The round busy indicator. Its arc is the text colour and the rest of the ring the track colour, in light and dark.'
    },
    appearances(() => [
      group('Sizes', examples(
        example('Small · 10px', SpinnerController.render({ size: 'small' })),
        example('Medium · 16px', SpinnerController.render()),
        example('Large · 24px', SpinnerController.render({ size: 'large' })))),
      group('In use', examples(
        example('With words', withWords('Loading documents…')),
        example('Alone, with srText', alone())))])))
}

export const Playground = playground(SpinnerController)

export const Sizes = {
  render: () => showcase(
    section({ title: 'Sizes', description: 'Small on the corner of an icon, where a status dot goes; medium next to words or inside a loading button; large only for a whole view or panel.' },
      examples(
        example('Small · 10px', SpinnerController.render({ size: 'small' })),
        example('Medium · 16px', SpinnerController.render()),
        example('Large · 24px', SpinnerController.render({ size: 'large' })))))
}

export const WithWords = {
  render: () => showcase(
    section({
      title: 'With words',
      description: 'The common case: the words say what is happening, so the spinner is hidden from screen readers.'
    },
    examples(
      example('Medium, next to words', withWords('Loading documents…')),
      example('Reading a pasted link', withWords('Reading the document…')))))
}

export const Alone = {
  render: () => showcase(
    section({
      title: 'Alone',
      description: 'With no words beside it, srText makes it a polite status that screen readers announce, in the caller’s words.'
    },
    examples(example('Large, srText "Loading your documents"', alone()))))
}

/**
 * The delay can only be seen when a spinner appears, so the button places
 * new spinners each time it is pressed.
 */
export const Delay = {
  render: () => {
    const area = document.createElement('div')
    const start = () => {
      const waits = document.createElement('div')
      render(examples(
        example('None', withWords('Shown at once')),
        example('Short · 300 ms', withWords('Shown after 300 ms', { delay: 'short' })),
        example('Long · 1000 ms', withWords('Shown after 1 second', { delay: 'long' }))), waits)
      area.replaceChildren(waits)
    }
    start()
    return showcase(
      section({
        title: 'Delay',
        description: 'A delayed spinner only appears if the wait lasts longer, so a quick answer never flashes it. Press the button to start a new wait.'
      },
      html`<button type="button" class="tw:self-start tw:border tw:border-edge tw:bg-surface tw:px-3 tw:py-1 tw:text-sm tw:text-ink"
        @click=${start}>Start a wait</button>`,
      area))
  }
}

export const Dark = {
  render: () => {
    const container = showcase(
      section({
        title: 'Dark',
        description: 'The arc follows the light text colour and the ring the dark track colour, on any surface and beside quieter words.'
      },
      examples(
        example('On the page', withWords('Loading documents…')),
        example('On a surface', html`<div class="tw:border tw:border-line tw:bg-surface tw:p-3">${withWords('Reading the document…')}</div>`),
        example('Beside muted words', html`<div class="tw:text-ink-muted">${withWords('Looking for documents on the page…')}</div>`),
        example('Large, alone', alone()))))
    container.dataset.appearance = 'dark'
    return container
  }
}
