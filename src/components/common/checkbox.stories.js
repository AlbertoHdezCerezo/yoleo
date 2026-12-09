import { expect, userEvent, waitFor } from 'storybook/test'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { html, render } from 'lit-html'
import { CheckboxController } from './checkbox_controller.js'
import { CheckboxGroupController } from './checkbox_group_controller.js'

export default { title: 'Common/Checkbox', parameters: { layout: 'fullscreen' } }

const FOLDER = 'Always use this folder for arxiv.org'
const box = (value, label, values = {}) => ({ values: { value, ...values }, slots: { default: label } })
const flag = (args = {}) => CheckboxController.render({ ...args, slots: { default: FOLDER, ...args.slots } })

const ACCEPTED = [
  box('pdf', 'PDF', { checked: true }),
  { ...box('epub', 'EPUB', { checked: true }), slots: { default: 'EPUB', caption: 'Books and long articles' } },
  box('html', 'Web page')
]
const FORMATS = [box('pdf', 'PDF', { checked: true }), box('epub', 'EPUB')]
const NO_FORMAT = [box('pdf', 'PDF'), box('epub', 'EPUB')]
const CHOOSE_ONE = { variant: 'danger', slots: { default: 'Choose at least one format.' } }

const PRESS_ME = 'Click any box, or its label, to check or uncheck it.'
const checkedOf = inputs => inputs.map(input => input.checked)

const states = () => examples(
  example('Unchecked', flag()),
  example('Checked', flag({ values: { checked: true } })),
  example('Indeterminate · some, not all', CheckboxController.render({ values: { indeterminate: true }, slots: { default: 'All documents' } })),
  example('Invalid', CheckboxController.render({ invalid: true, slots: { default: 'I understand this deletes the files' } })))

const inactive = () => examples(
  example('Inactive · unchecked', flag({ inactive: true })),
  example('Inactive · checked', flag({ inactive: true, values: { checked: true } })),
  example('Inactive · indeterminate', CheckboxController.render({ inactive: true, values: { indeterminate: true }, slots: { default: 'All documents' } })))

const withCaption = () => examples(
  example('Caption', CheckboxController.render({ values: { checked: true }, slots: { default: 'EPUB', caption: 'Books and long articles' } })),
  example('Caption · inactive', CheckboxController.render({ inactive: true, slots: { default: 'EPUB', caption: 'Books and long articles' } })))

const acceptedFormats = () => CheckboxGroupController.render({
  slots: { label: 'Accepted formats', checkboxes: ACCEPTED, caption: 'YoLeo downloads the first of these a page offers.' }
})
const inactiveGroup = () => CheckboxGroupController.render({ inactive: true, slots: { label: 'Formats', checkboxes: FORMATS } })

// A view's own label in a column of its own, as the Configurations draw it (Cp03).
const formatsInARow = id => html`
  <div class="tw:flex tw:flex-wrap tw:items-baseline tw:gap-x-6 tw:gap-y-2">
    <span id=${id} class="tw:w-24 tw:font-ui tw:text-sm tw:font-semibold tw:text-ink">Formats</span>
    ${CheckboxGroupController.render({ direction: 'horizontal', aria: { labelledby: id }, slots: { checkboxes: FORMATS } })}
  </div>`

const formatsWithAnError = () => CheckboxGroupController.render({
  direction: 'horizontal',
  slots: { label: 'Formats', checkboxes: NO_FORMAT, validation: CHOOSE_ONE }
})

const ROWS = ['Annual report 2025', 'Attention is all you need', 'Field notes, March']
const SELECT_ALL = 'all'

/**
 * The selection panel's select all and the rows it selects, with the view that owns the selection stood in
 * for: it takes each change, updates the selection and renders the boxes again. Ticking select all (from
 * empty or from the dash) selects every row, unticking it clears them, and it shows the dash while only
 * some rows are selected. The real panel and list are SelectionPanel (#76) and the document list (#56).
 *
 * @returns {HTMLDivElement}
 */
const rowSelection = () => {
  const container = document.createElement('div')
  container.className = 'tw:contents'
  const draw = selected => {
    const count = selected.filter(Boolean).length
    const changed = ({ target }) => draw(target.value === SELECT_ALL
      ? ROWS.map(() => target.checked)
      : selected.map((wasSelected, index) => (String(index) === target.value ? target.checked : wasSelected)))
    render(html`
      <div class="tw:w-80 tw:max-w-full tw:border tw:border-line tw:bg-surface" @change=${changed}>
        <div class="tw:flex tw:items-center tw:gap-2 tw:border-b tw:border-line tw:px-2 tw:py-1.5">
          ${CheckboxController.render({
            labelVisuallyHidden: true,
            values: { value: SELECT_ALL, checked: count === ROWS.length, indeterminate: count > 0 && count < ROWS.length },
            slots: { default: 'Select all documents' }
          })}
          <span class="tw:font-ui tw:text-sm tw:font-semibold tw:text-ink">${count} selected</span>
        </div>
        <ul class="tw:m-0 tw:list-none tw:p-0">
          ${ROWS.map((title, index) => html`
            <li class="tw:flex tw:items-center tw:gap-2 tw:px-2 tw:py-1.5">
              ${CheckboxController.render({
                labelVisuallyHidden: true,
                values: { value: String(index), checked: selected[index] },
                slots: { default: `Select ${title}` }
              })}
              <span class="tw:min-w-0 tw:truncate tw:font-ui tw:text-sm tw:text-ink">${title}</span>
            </li>`)}
        </ul>
      </div>`, container)
  }
  draw([true, true, false])
  return container
}

export const Overview = {
  render: () => showcase(section({
    title: 'Checkbox',
    description: 'A native checkbox, restyled, with its label and an optional caption: the whole row is clickable. ' +
      'Checked, indeterminate, inactive and invalid. A group asks one question of several boxes, in a column or a ' +
      `row, with one message for the whole group. ${PRESS_ME}`
  }, appearances(() => html`
    ${group('States', states())}
    ${group('Inactive', inactive())}
    ${group('With a caption', withCaption())}
    ${group('Row selection · hidden labels', rowSelection())}
    ${group('Groups', column(
      example('Vertical · Accepted formats', acceptedFormats()),
      example('Horizontal · with an error', formatsWithAnError())))}`)))
}

export const Playground = playground(CheckboxController, { args: { slots: { default: FOLDER } } })

export const GroupPlayground = playground(CheckboxGroupController, {
  args: { slots: { label: 'Formats', checkboxes: FORMATS, caption: 'The formats YoLeo looks for on this site.' } }
})

export const States = {
  render: () => showcase(section({
    title: 'States',
    description: 'Unchecked, checked with the tick, indeterminate with the dash (select all, some rows chosen), and ' +
      `invalid, with a red edge, for a single box that must be ticked. ${PRESS_ME}`
  }, appearances(states)))
}

export const WithACaption = {
  render: () => showcase(section({
    title: 'With a caption',
    description: 'A line under the label that explains the choice. It describes the box, so screen readers read it ' +
      'after the name.'
  }, appearances(withCaption)))
}

export const Group = {
  render: () => showcase(section({
    title: 'Group',
    description: 'A fieldset whose legend asks the question, with the boxes in a column. Screen readers say the ' +
      'question before the first box: "Accepted formats, PDF, checkbox, checked".'
  }, appearances(acceptedFormats)))
}

export const GroupInARow = {
  render: () => showcase(section({
    title: 'Group in a row',
    description: 'The boxes side by side, wrapping when the pane is narrow, named by a label the view already shows ' +
      'in its own column.'
  }, appearances(appearance => formatsInARow(`formats-label-${appearance}`))))
}

export const GroupWithAnError = {
  render: () => showcase(section({
    title: 'Group with an error',
    description: 'The message sits under the boxes and describes the whole group; the boxes keep their look. ' +
      'Moving focus to the first box when the message appears is the view\'s job.'
  }, appearances(formatsWithAnError)))
}

export const RowSelection = {
  render: () => showcase(section({
    title: 'Row selection',
    description: 'Hidden labels, only where the row shows what the box is about. The label is a 24px target around ' +
      'the square, and its name says it in full: "Select Annual report 2025". Ticking select all selects every row, ' +
      'unticking it clears them, and it shows the dash while only some rows are selected. The view does that, not ' +
      'the checkbox: the panel and the rows stand in for SelectionPanel (#76) and the document list (#56).'
  }, appearances(rowSelection))),
  play: async ({ canvasElement }) => {
    const panel = canvasElement.querySelector('[data-appearance="light"]')
    const [all, ...rows] = [...panel.querySelectorAll('input')]
    await expect(all.indeterminate).toBe(true)

    await userEvent.click(all)
    await waitFor(() => expect(checkedOf([all, ...rows])).toEqual([true, true, true, true]))
    await expect(all.indeterminate).toBe(false)

    await userEvent.click(all)
    await waitFor(() => expect(checkedOf([all, ...rows])).toEqual([false, false, false, false]))

    await userEvent.click(rows[0])
    await waitFor(() => expect(all.indeterminate).toBe(true))
    await expect(checkedOf(rows)).toEqual([true, false, false])

    await userEvent.click(rows[1])
    await userEvent.click(rows[2])
    await waitFor(() => expect(all.checked).toBe(true))
    await expect(all.indeterminate).toBe(false)
  }
}

export const Inactive = {
  render: () => showcase(section({
    title: 'Inactive',
    description: 'Greyed, with aria-disabled: it stays reachable with Tab, and a click or Space does nothing. A checked ' +
      'inactive box keeps its tick on a grey fill.'
  }, appearances(() => html`${group('Single boxes', inactive())}${group('A whole group', inactiveGroup())}`))),
  play: async ({ canvasElement }) => {
    const input = canvasElement.querySelector('input[aria-disabled="true"]')
    await userEvent.click(input)
    await expect(input).not.toBeChecked()
  }
}

export const Focus = {
  render: () => showcase(section({
    title: 'Focus',
    description: 'Tab reaches the box and draws a bolder edge; Space checks and unchecks it. Screen readers say ' +
      `"${FOLDER}, checkbox, not checked".`
  }, column(example('Tab, then Space', flag())))),
  play: async ({ canvasElement }) => {
    const input = canvasElement.querySelector('input')
    await userEvent.tab()
    await expect(input).toHaveFocus()

    await userEvent.keyboard(' ')
    await waitFor(() => expect(input).toBeChecked())

    await userEvent.keyboard(' ')
    await waitFor(() => expect(input).not.toBeChecked())
    await userEvent.keyboard(' ')
    await waitFor(() => expect(input).toBeChecked())
    await expect(input).toHaveFocus()
  }
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every state on a dark page. The tick and the dash are theme images, so they follow the appearance.'
  }, group('States', states()), group('Inactive', inactive()), group('With a caption', withCaption()),
  group('Row selection', rowSelection()), group('Group with an error', formatsWithAnError()),
  group('Inactive group', inactiveGroup())))
}
