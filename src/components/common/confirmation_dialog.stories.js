import { html, render } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { ButtonController } from './button_controller.js'
import { ConfirmationDialogController } from './confirmation_dialog_controller.js'
import { TextController } from './text_controller.js'

export default { title: 'Common/ConfirmationDialog', parameters: { layout: 'fullscreen' } }

// Made-up content only. Each one is a screen's wording.
const DELETE_TWO = {
  heading: 'Delete 2 documents for good?',
  default: '“Attention Is All You Need” and “Quarterly letter, Q3” will be removed from your reMarkable, including any ' +
    'notes you wrote on them. This can’t be undone.',
  cancelButton: 'Cancel',
  confirmButton: 'Delete for good'
}
const REMOVE_THREE = {
  heading: 'Remove 3 downloads from the list?',
  subtitle: 'The documents stay on your reMarkable; only YoLeo’s record of these downloads goes.',
  default: 'This can’t be undone.',
  cancelButton: 'Keep them',
  confirmButton: 'Remove 3'
}
const REMOVE_ONE = {
  heading: 'Remove “Quarterly letter, Q3” from the list?',
  subtitle: 'Only YoLeo’s record of this download goes. This can’t be undone.',
  default: 'Nothing changes on your reMarkable.',
  cancelButton: 'Keep it',
  confirmButton: 'Remove'
}
const DELETE_FOR_GOOD = {
  heading: 'Delete “Lecture notes, week 3” for good?',
  subtitle: 'It disappears from your reMarkable and from its trash. This can’t be undone.',
  default: 'YoLeo keeps its download in the list, so you can send it again.',
  cancelButton: 'Keep it',
  confirmButton: 'Delete for good'
}
const DELETE_SITE = {
  heading: 'Delete the configuration for arxiv.org?',
  subtitle: 'Downloads from arxiv.org will use the default configuration again. Documents already sent stay where they are.',
  cancelButton: 'Keep it',
  confirmButton: 'Delete'
}
const DELETE_THREE_SITES = {
  heading: 'Delete 3 site configurations?',
  subtitle: 'Downloads from these sites will use the default configuration again.',
  default: 'arxiv.org, gutenberg.org, proceedings.neurips.cc',
  cancelButton: 'Keep them',
  confirmButton: 'Delete 3'
}
const LONG_HEADING = {
  heading: 'Delete “Proceedings of the Thirty-Ninth Annual Conference on Neural Information Processing Systems, volume 2 ' +
    '(supplementary material and appendices)” for good?',
  subtitle: 'It disappears from your reMarkable and from its trash. This can’t be undone.',
  cancelButton: 'Keep it',
  confirmButton: 'Delete for good'
}

const NO_ANSWER = 'No answer yet.'

/**
 * The view stood in for: a trigger opens the confirmation by rendering it with `open: true`, its `close` sets the
 * view's value back to false, and a status line under the trigger says which answer the view received.
 *
 * @param {{ id: string, trigger: string, slots: object }} options
 * @returns {HTMLDivElement}
 */
const confirmationView = ({ id, trigger, slots }) => {
  const container = document.createElement('div')
  const state = { open: false, answer: NO_ANSWER }
  const draw = () => render(html`
    <div class="tw:flex tw:flex-col tw:items-start tw:gap-2">
      ${ButtonController.render({ id: `${id}-trigger`, slots: { default: trigger } })}
      ${TextController.render({ tag: 'p', font: 'ui', size: 'small', tone: 'muted', attributes: { role: 'status' }, slots: { default: state.answer } })}
    </div>
    ${ConfirmationDialogController.render({ id, values: { open: state.open }, slots })}`, container)
  const set = (changes) => {
    Object.assign(state, changes)
    draw()
  }

  container.addEventListener('click', ({ target }) => {
    if (target.closest(`#${id}-trigger`)) set({ open: true })
  })
  container.addEventListener('yo-common--confirmation-dialog:confirm', () => set({ answer: `Confirmed: ${slots.confirmButton}.` }))
  container.addEventListener('yo-common--confirmation-dialog:cancel', () => set({ answer: `Cancelled: ${slots.cancelButton}.` }))
  container.addEventListener('yo-common--confirmation-dialog:close', () => set({ open: false }))

  draw()
  return container
}

const triggerIn = canvasElement => canvasElement.querySelector('[id$="-trigger"]')

// A closed dialog shows nothing, so each story opens its confirmation from its trigger.
const openTheConfirmation = async ({ canvasElement }) => {
  await userEvent.click(triggerIn(canvasElement))
  await waitFor(() => expect(canvasElement.querySelector('dialog').open).toBe(true))
}

/**
 * One screen's confirmation, behind its trigger.
 *
 * @param {{ id: string, title: string, description: string, label: string, trigger: string, slots: object }} options
 * @returns {object} the story
 */
const screenStory = ({ id, title, description, label, trigger, slots }) => ({
  render: () => showcase(section({ title, description }, examples(example(label, confirmationView({ id, trigger, slots }))))),
  play: openTheConfirmation
})

// Open in place rather than as a modal, so both appearances show at once: the dialog sits in the flow of its panel
// on the backdrop's veil, never wider than the panel.
const inPlace = (appearance) => html`
  <div class="tw:flex tw:justify-center tw:bg-backdrop tw:p-4 tw:[&_dialog]:relative tw:[&_dialog]:max-w-full">
    ${ConfirmationDialogController.render({ id: `overview-${appearance}`, slots: DELETE_TWO })}
  </div>`

export const Overview = {
  render: () => showcase(section({
    title: 'ConfirmationDialog',
    description: 'The small dialog every irreversible action opens first: a question for its heading, what will be ' +
      'lost and whether it can be undone, the safe button first and focused, and a danger button that repeats the ' +
      'heading\'s verb. Shown open in place here, on the backdrop\'s veil; the other stories open it as a modal.'
  }, group('Delete 2 documents for good, in light and dark', appearances(inPlace)))),
  // A dialog is hidden until it opens: these open in place (not as modals, so both show at once).
  play: async ({ canvasElement }) => {
    canvasElement.querySelectorAll('dialog').forEach(dialog => dialog.show())
  }
}

export const Playground = playground(ConfirmationDialogController, {
  args: { open: true, slots: DELETE_TWO }
})

export const RemoveABatch = {
  name: 'Remove a batch from the list',
  ...screenStory({
    id: 'remove-batch',
    title: 'Remove a batch from the list · Dp13',
    description: 'Three downloads chosen in the selection panel: the heading names the count, the subtitle says what ' +
      'stays, and the danger button repeats the verb and the count.',
    label: 'A batch of three',
    trigger: 'Remove 3…',
    slots: REMOVE_THREE
  })
}

export const RemoveOne = {
  name: 'Remove one from the list',
  ...screenStory({
    id: 'remove-one',
    title: 'Remove one from the list · Dp22',
    description: 'One download, named in the heading: the body says that nothing changes on the reMarkable.',
    label: 'One download',
    trigger: 'Remove…',
    slots: REMOVE_ONE
  })
}

export const DeleteForGood = {
  name: 'Delete for good',
  ...screenStory({
    id: 'delete-for-good',
    title: 'Delete for good · Op15',
    description: 'A document in the trash, deleted from the reMarkable for good: the subtitle says it can\'t be ' +
      'undone, and the body what YoLeo keeps.',
    label: 'One document',
    trigger: 'Delete for good…',
    slots: DELETE_FOR_GOOD
  })
}

export const DeleteASite = {
  name: 'Delete a site configuration',
  ...screenStory({
    id: 'delete-site',
    title: 'Delete a site configuration · Cp12',
    description: 'No body: the subtitle alone says what happens next, and the dialog is described by it.',
    label: 'One site, no body',
    trigger: 'Delete…',
    slots: DELETE_SITE
  })
}

export const DeleteThreeSites = {
  name: 'Delete 3 site configurations',
  ...screenStory({
    id: 'delete-sites',
    title: 'Delete 3 site configurations · Cs19',
    description: 'A batch of sites: the body lists them, so the decision names everything it removes.',
    label: 'Three sites, listed in the body',
    trigger: 'Delete 3…',
    slots: DELETE_THREE_SITES
  })
}

export const Keyboard = {
  render: () => showcase(section({
    title: 'Keyboard',
    description: 'Focus starts on the safe button, so Enter right after opening keeps everything, and focus goes back ' +
      'to the trigger. Tab reaches the danger button; Enter there confirms. Escape is the same as the safe button.'
  }, examples(example('Safe by default', confirmationView({ id: 'keyboard', trigger: 'Remove 3…', slots: REMOVE_THREE }))))),
  play: async ({ canvasElement }) => {
    const trigger = triggerIn(canvasElement)
    const dialog = canvasElement.querySelector('dialog')
    const [safe, danger] = dialog.querySelectorAll('[data-component="common--button"]')
    // The view draws its status line again with each answer, so it is looked up each time.
    const status = () => canvasElement.querySelector('[role="status"]')

    trigger.focus()
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(dialog.open).toBe(true))
    await expect(document.activeElement).toBe(safe)
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(dialog.open).toBe(false))
    await expect(document.activeElement).toBe(trigger)
    await waitFor(() => expect(status()).toHaveTextContent(REMOVE_THREE.cancelButton))

    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(dialog.open).toBe(true))
    await userEvent.tab()
    await expect(document.activeElement).toBe(danger)
    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(dialog.open).toBe(false))
    await expect(document.activeElement).toBe(trigger)
    await waitFor(() => expect(status()).toHaveTextContent(REMOVE_THREE.confirmButton))

    await userEvent.keyboard('{Enter}')
    await waitFor(() => expect(dialog.open).toBe(true))
    // A synthetic Escape never reaches the browser's dialog: requestClose() runs what Escape does (cancel, then close).
    dialog.requestClose()
    await waitFor(() => expect(dialog.open).toBe(false))
    await expect(document.activeElement).toBe(trigger)
    await waitFor(() => expect(status()).toHaveTextContent(REMOVE_THREE.cancelButton))
  }
}

export const LongHeading = {
  ...screenStory({
    id: 'long-heading',
    title: 'Long heading',
    description: 'A long document name wraps in the heading rather than being cut: the question must be read whole.',
    label: 'A document with a long name',
    trigger: 'Delete for good…',
    slots: LONG_HEADING
  })
}

export const Dark = {
  globals: { appearance: 'dark' },
  ...screenStory({
    id: 'dark',
    title: 'Dark',
    description: 'The same confirmation on a dark page: the surface, the ink rule, the footer and the danger button ' +
      'come from the theme.',
    label: 'Remove 3, in dark',
    trigger: 'Remove 3…',
    slots: REMOVE_THREE
  })
}
