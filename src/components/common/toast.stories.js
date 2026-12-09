import { html, render } from 'lit-html'
import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, group, section, showcase } from '../../../.storybook/showcase.js'
import { ButtonController } from './button_controller.js'
import { ToastController } from './toast_controller.js'

export default { title: 'Common/Toast', parameters: { layout: 'fullscreen' } }

const DISMISS = 'Dismiss'
const SAVED = 'Saved. New downloads from arxiv.org use it.'
const RENAME_FAILED = 'Couldn’t rename: the name is empty.'
const VARIANTS = [
  ['default', 'Default · info', 'Checked 12 sites. None needed a change.'],
  ['success', 'Success · check', SAVED],
  ['attention', 'Attention · alert', 'Sent before on 12 Nov to /YoLeo/Papers.'],
  ['danger', 'Danger · no-access', RENAME_FAILED]
]
const FROM_THE_SCREENS = [
  ['Saved (Cm11)', SAVED],
  ['Removed from the list (Dm18)', 'Removed “Quarterly letter, Q3” from the list.'],
  ['Batch done (Cm20)', 'Deleted 3 site configurations.'],
  ['Renamed (Om12)', 'Renamed on your reMarkable.']
]
const GERMAN = 'Gespeichert. Neue Downloads von arxiv.org verwenden ab sofort diese Konfiguration, auch für Seiten, die du schon geöffnet hast.'

// A view's content area, as wide as the popup's, the toast floating at its bottom centre. Its width is capped
// by the viewport less the page's and a light or dark panel's padding (two panels side by side from md on).
const AREA = 'tw:relative tw:w-120 tw:max-w-[calc(100vw-5.75rem)] tw:md:max-w-[calc(50vw-4.25rem)] ' +
  'tw:border tw:border-line tw:bg-page'

/**
 * A view's content area holding one toast, tall enough for it to float in.
 *
 * @param {unknown} toast what Toast.render() returns
 * @returns {import('lit-html').TemplateResult}
 */
const area = toast => html`<div class="${AREA} tw:h-24">${toast}</div>`

// Toasts that stay, so a page of examples keeps showing them.
const staying = (variant, message) => ToastController.render({ variant, values: { message, duration: 'none', dismissLabel: DISMISS } })

const variants = () => column(...VARIANTS.map(([variant, label, message]) => example(label, area(staying(variant, message)))))

/**
 * A button that sends the toast its message, as a view's action does, and the content area
 * the toast floats in. The view forgets the message on `hide`, so the button can send it
 * again. The click and hide handlers stand in for the view.
 *
 * @param {object} options
 * @param {string} options.press the button's label
 * @param {object} options.toast Toast's render() arguments, its message among the values
 * @param {boolean} [options.shown] whether the toast shows from the start
 * @param {unknown} [options.content] what the content area holds besides the toast
 * @param {string} [options.height] the content area's least height, a class
 * @returns {HTMLDivElement}
 */
const sender = ({ press, toast, shown = false, content = '', height = 'tw:min-h-24' }) => {
  const container = document.createElement('div')
  container.className = 'tw:flex tw:w-full tw:flex-col tw:items-start tw:gap-3'
  const draw = message => render(html`
    <div class="tw:contents" @click=${() => draw(toast.values.message)}>${ButtonController.render({ slots: { default: press } })}</div>
    <div class="${AREA} ${height}" @yo-common--toast:hide=${() => draw('')}>
      ${content}
      ${ToastController.render({ ...toast, values: { ...toast.values, message } })}
    </div>`, container)
  draw(shown ? toast.values.message : '')
  return container
}

const fromTheScreens = () => column(...FROM_THE_SCREENS.map(([label, message]) => example(label, sender({
  press: 'Show again', shown: true, toast: { variant: 'success', values: { message } }
}))))

const longMessage = () => column(example('German · long, wraps at 420px', sender({
  press: 'Show again',
  shown: true,
  // room for four lines in a narrow pane
  height: 'tw:min-h-40',
  toast: { variant: 'success', attributes: { lang: 'de' }, values: { message: GERMAN, duration: 'long' } }
})))

// Plain markup stands in for List (#56): the rows the toast floats over.
const ROWS = ['Attention is all you need', 'Quarterly letter, Q3', 'The Economist · 30 Nov', 'Field notes on e-ink']
const list = html`
  <ul class="tw:m-0 tw:list-none tw:p-0 tw:pb-20 tw:font-ui tw:text-sm">
    ${ROWS.map(title => html`<li class="tw:border-b tw:border-line tw:px-4 tw:py-3">${title}</li>`)}
  </ul>`

const inTheContentArea = () => column(example('Over the list, at the popup’s width (Cm11)', sender({
  press: 'Show again', shown: true, content: list, toast: { variant: 'success', values: { message: SAVED } }
})))

export const Overview = {
  render: () => showcase(section({
    title: 'Toast',
    description: 'A short message that floats at the bottom of a view after an action: an icon coloured by the ' +
      'variant and one sentence. It is announced politely and leaves by itself, unless it is a failure, which stays ' +
      'until dismissed.'
  }, appearances(() => html`
    ${group('Variants', variants())}
    ${group('Stays until dismissed', column(example('Danger · with its dismiss button (Nw01)',
      area(staying('danger', RENAME_FAILED)))))}`)))
}

export const Playground = playground(ToastController, {
  args: { message: SAVED, dismissLabel: DISMISS },
  frame: component => area(component)
})

export const Variants = {
  render: () => showcase(section({
    title: 'Variants',
    description: 'The variant picks the icon and its colour: info, check, alert or no-access. Success, attention ' +
      'and danger also colour the edge and wash the box faintly, so the toast stands out from the view under it. Shown with duration none, ' +
      'so they stay and carry the dismiss button.'
  }, appearances(variants)))
}

export const FromTheScreens = {
  render: () => showcase(section({
    title: 'From the screens',
    description: 'The success toasts of the agreed screens, for results the screen doesn’t show by itself. Each ' +
      'leaves after 6 seconds; Show again sends it once more.'
  }, fromTheScreens()))
}

export const LeavesByItself = {
  render: () => showcase(section({
    title: 'Leaves by itself',
    description: 'Press Save: the toast appears and leaves after 6 seconds. The time pauses while the pointer is ' +
      'over it, while focus is inside it and while the page is hidden.'
  }, column(example('Success · short, 6 seconds', sender({ press: 'Save', toast: { variant: 'success', values: { message: SAVED } } }))))),
  play: async ({ canvasElement }) => {
    await userEvent.click(canvasElement.querySelector('button'))
    const box = await waitFor(() => {
      const status = canvasElement.querySelector('[role="status"]')
      expect(status).toHaveTextContent(SAVED)
      return status.firstElementChild
    })

    // past its 6 seconds while the pointer is over it, and still there
    await userEvent.hover(box)
    await new Promise(resolve => setTimeout(resolve, 6500))
    await expect(canvasElement.querySelector('[role="status"]')).toHaveTextContent(SAVED)
    await userEvent.unhover(box)
  }
}

export const LongMessage = {
  render: () => showcase(section({
    title: 'Long message',
    description: 'For a message of more than about 15 words, duration long keeps it for 10 seconds. It wraps beside ' +
      'the icon at 420px.'
  }, longMessage()))
}

export const DangerStays = {
  render: () => showcase(section({
    title: 'Danger stays',
    description: 'A failure stays until its dismiss button is pressed. Press Rename, then Tab to Dismiss and press ' +
      'it: focus goes back to Rename.'
  }, column(example('Danger · stays until dismissed (Nw01)', sender({
    press: 'Rename', toast: { variant: 'danger', values: { message: RENAME_FAILED, dismissLabel: DISMISS } }
  }))))),
  play: async ({ canvasElement }) => {
    const rename = canvasElement.querySelector('button')
    await userEvent.click(rename)
    await waitFor(() => expect(canvasElement.querySelector('[role="status"]')).toHaveTextContent(RENAME_FAILED))

    await userEvent.tab()
    const dismiss = canvasElement.querySelector('[role="status"] button')
    await expect(dismiss).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    await waitFor(() => expect(canvasElement.querySelector('[role="status"]')).toBeEmptyDOMElement())
    await expect(rename).toHaveFocus()
  }
}

export const InTheContentArea = {
  render: () => showcase(section({
    title: 'In the content area',
    description: 'The view renders its toast inside its content area, so it floats 20px above the bottom of the ' +
      'list, centred, and follows the view’s content in reading order.'
  }, inTheContentArea()))
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every variant and use on a dark page. Colours are theme tokens, so the toast follows the appearance.'
  }, group('Variants', variants()), group('From the screens', fromTheScreens()), group('Long message', longMessage()),
  group('In the content area', inTheContentArea())))
}
