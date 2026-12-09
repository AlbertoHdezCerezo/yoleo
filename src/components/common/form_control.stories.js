import { expect, userEvent, waitFor } from 'storybook/test'
import { html, render } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, group, section, showcase } from '../../../.storybook/showcase.js'
import { PickerFolder } from './folder_picker_controller.js'
import { FormControlController } from './form_control_controller.js'

export default { title: 'Common/FormControl', parameters: { layout: 'fullscreen' } }

const NAME = 'Attention Is All You Need'
const GIVE_A_NAME = 'Give the document a name.'
const SITE_CAPTION = 'Applies to links on this site and its subdomains.'
const ENTER_A_SITE = 'Enter a site, like arxiv.org.'
const CODE_CAPTION = 'Letters and numbers. Capitals or not, it doesn\'t matter.'
const CODE_FAILED = 'This code didn\'t work. Check the characters, or get a new code.'
const FOLDER_CAPTION = 'Downloads from this site go to this folder.'
const FOLDER_GONE = 'This folder is no longer on your reMarkable. Choose another.'
const LANGUAGES = [
  { values: { value: 'en', lang: 'en' }, slots: { default: 'English' } },
  { values: { value: 'de', lang: 'de' }, slots: { default: 'Deutsch' } },
  { values: { value: 'es', lang: 'es' }, slots: { default: 'Español' } }
]
// Capped by the viewport: an example's figure is as wide as its content, so a percentage can't shrink it.
const FIELD_WIDTH = 'tw:w-[min(20rem,calc(100vw-7rem))]'
const ROW_WIDTH = 'tw:w-[min(26rem,calc(100vw-7rem))]'

const danger = text => ({ variant: 'danger', slots: { default: text } })

/** @returns {PickerFolder[]} My files › Books, Papers, YoLeo, all listed, so nothing waits for a view */
const folders = () => [new PickerFolder({
  id: 'root',
  name: 'My files',
  path: '/',
  children: [
    new PickerFolder({ id: 'books', name: 'Books', path: '/Books', children: [] }),
    new PickerFolder({ id: 'papers', name: 'Papers', path: '/Papers', children: [] }),
    new PickerFolder({ id: 'yoleo', name: 'YoLeo', path: '/YoLeo', children: [] })
  ]
})]

/** The folder picker's options in a form: /YoLeo chosen, or /Papers. */
const folderPicker = ({ id = 'yoleo', path = '/YoLeo' } = {}) => ({
  values: { path, selectedId: id, treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
  props: { folders: folders() },
  slots: { hint: 'Only folders are listed, never your documents.' }
})

/** A field as wide as the panels draw it, or as given. */
const sized = (content, width = FIELD_WIDTH) => html`<div class=${width}>${content}</div>`

// The sheet's three form controls (3 · Forms)
const withCaption = () => sized(FormControlController.render({
  slots: { label: 'Site', textInput: { values: { value: 'arxiv.org' } }, caption: SITE_CAPTION }
}))
const requiredAndInvalid = () => sized(FormControlController.render({
  invalid: true,
  values: { required: true, touched: true },
  slots: { label: 'Name', textInput: { values: { value: '' } }, validation: danger(GIVE_A_NAME) }
}))
const saved = () => sized(FormControlController.render({
  values: { touched: true },
  slots: {
    label: 'Size limit',
    textInput: { values: { value: '50', inputmode: 'numeric' } },
    validation: { variant: 'success', slots: { default: 'Saved' } }
  }
}))

// The agreed screens
const rename = () => sized(FormControlController.render({ slots: { label: 'Name', textInput: { values: { value: NAME } } } }))
const language = () => sized(FormControlController.render({ slots: { label: 'Language', select: { values: { value: 'en' }, slots: { options: LANGUAGES } } } }))
const pairingCode = ({ failed = false } = {}) => FormControlController.render({
  invalid: failed,
  values: { touched: failed },
  slots: { label: 'Pairing code', codeInput: {}, caption: CODE_CAPTION, validation: failed ? danger(CODE_FAILED) : null }
})
const newDownloadName = ({ invalid = false, inactive = false } = {}) => sized(FormControlController.render({
  layout: 'horizontal',
  labelWidth: 'narrow',
  invalid,
  inactive,
  values: { touched: invalid },
  slots: { label: 'Name', textInput: { variant: 'inPlace', values: { value: invalid ? '' : NAME } }, validation: invalid ? danger(GIVE_A_NAME) : null }
}), ROW_WIDTH)
const configurationsSite = ({ invalid = false } = {}) => sized(FormControlController.render({
  layout: 'horizontal',
  invalid,
  values: { touched: invalid },
  slots: {
    label: 'Site',
    textInput: { size: 'small', values: { value: invalid ? 'arxiv' : 'arxiv.org', placeholder: 'example.org' } },
    caption: SITE_CAPTION,
    validation: invalid ? danger(ENTER_A_SITE) : null
  }
}), ROW_WIDTH)

// The Folder row, labelled by the form control
const verticalFolder = () => sized(FormControlController.render({ slots: { label: 'Folder', folderPicker: folderPicker() } }))
const newDownloadFolder = ({ inactive = false } = {}) => sized(FormControlController.render({
  layout: 'horizontal',
  labelWidth: 'narrow',
  inactive,
  slots: { label: 'Folder', folderPicker: folderPicker() }
}), ROW_WIDTH)
const configurationFolder = ({ invalid = false } = {}) => sized(FormControlController.render({
  layout: 'horizontal',
  invalid,
  values: { required: true, touched: invalid },
  slots: {
    label: 'Folder',
    folderPicker: folderPicker({ id: 'papers', path: '/Papers' }),
    caption: FOLDER_CAPTION,
    validation: invalid ? danger(FOLDER_GONE) : null
  }
}), ROW_WIDTH)

/**
 * Rename (Op11), with the view that owns the name stood in for: on every `input` it renders the form control
 * again with the name, and with a message while the name is empty. FormControl decides when that message shows.
 *
 * @returns {HTMLDivElement}
 */
const renameWithValidation = () => {
  const container = document.createElement('div')
  container.className = FIELD_WIDTH
  const draw = (name) => render(FormControlController.render({
    id: 'rename',
    invalid: !name,
    values: { required: true },
    slots: { label: 'Name', textInput: { values: { value: name } }, validation: name ? null : danger(GIVE_A_NAME) }
  }), container)
  container.addEventListener('input', ({ target }) => draw(target.value))
  draw(NAME)
  return container
}

const sheet = () => group('The sheet',
  column(
    example('With a caption', withCaption()),
    example('Required and invalid', requiredAndInvalid()),
    example('With a success message', saved())))

const inUse = () => group('In use',
  column(
    example('Rename (Op11)', rename()),
    example('Language (PairW1)', language()),
    example('Pairing code, with its caption (PairW2)', pairingCode()),
    example('Pairing code that didn\'t work (PairS2)', pairingCode({ failed: true }))))

const horizontal = () => group('Horizontal',
  column(
    example('New download · Name, invalid · narrow column (Fn04)', newDownloadName({ invalid: true })),
    example('New download · Folder · narrow column (Fn04)', newDownloadFolder()),
    example('Configurations · Site, with its caption · wide column (Cp03)', configurationsSite()),
    example('Configuration editor · Folder, required, with its caption · wide column (Cp02)', configurationFolder())))

export const Overview = {
  render: () => showcase(section({
    title: 'FormControl',
    description: 'A label, one control, a caption and a validation message, wired together: the label names the control, ' +
      'the caption and the message describe it, and the message shows once the user has left the field.'
  }, appearances(() => html`${sheet()}${inUse()}${horizontal()}`)))
}

export const Playground = playground(FormControlController, {
  args: {
    invalid: true,
    slots: {
      label: 'Name',
      textInput: { values: { value: '' } },
      caption: 'Taken from the link. You can change it.',
      validation: { variant: 'danger', slots: { default: GIVE_A_NAME } }
    }
  }
})

export const Vertical = {
  render: () => showcase(section({
    title: 'Vertical',
    description: 'The label above the field, 6px apart: the sheet, dialogs and set-up. Clicking the label focuses the field.'
  }, column(
    example('Rename (Op11)', rename()),
    example('Folder', verticalFolder()))))
}

export const Required = {
  render: () => showcase(section({
    title: 'Required',
    description: 'A red asterisk after the label for sighted users; screen readers hear "required" once, from the field.'
  }, appearances(() => column(example('Required', sized(FormControlController.render({
    values: { required: true },
    slots: { label: 'Name', textInput: { values: { value: NAME } } }
  })))))))
}

export const Caption = {
  render: () => showcase(section({
    title: 'Caption',
    description: 'A hint under the field, read after its name: the expected format, or what happens.'
  }, column(
    example('With a caption', withCaption()),
    example('A code with its caption (PairW2)', pairingCode()))))
}

export const Validation = {
  render: () => showcase(section({
    title: 'Validation',
    description: 'The message waits until the user has left the field, so a first try is never interrupted. ' +
      'Once shown, it goes as soon as the value is right. Empty the name, then press Tab.'
  }, column(example('Rename, required (Op11)', renameWithValidation())))),
  play: async ({ canvasElement }) => {
    const input = canvasElement.querySelector('#rename-input')
    const message = () => canvasElement.querySelector('#rename-validation')

    await userEvent.clear(input)
    expect(message()).toBeNull()
    expect(input).not.toHaveAttribute('aria-invalid')

    await userEvent.tab()
    await waitFor(() => expect(message()).not.toBeNull())
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', 'rename-validation')

    await userEvent.type(input, 'Q3 report')
    await waitFor(() => expect(message()).toBeNull())
    expect(input).not.toHaveAttribute('aria-invalid')
    expect(input).not.toHaveAttribute('aria-describedby')
  }
}

export const Success = {
  render: () => showcase(section({
    title: 'Success',
    description: 'A success message says the value was taken, without marking the field invalid.'
  }, appearances(() => column(example('Saved', saved())))))
}

export const HorizontalWide = {
  name: 'Horizontal, wide',
  render: () => showcase(section({
    title: 'Horizontal, wide',
    description: 'The label in a 96px column on the left, as in Configurations; the caption and the message line up under the field.'
  }, appearances(() => column(
    example('Site, with its caption (Cp03)', configurationsSite()),
    example('Site, invalid (Cp05)', configurationsSite({ invalid: true })),
    example('Folder, required, with its caption (Cp02)', configurationFolder())))))
}

export const HorizontalNarrow = {
  name: 'Horizontal, narrow',
  render: () => showcase(section({
    title: 'Horizontal, narrow',
    description: 'The label in a 48px column, as New download draws the name editable in place.'
  }, appearances(() => column(
    example('Name (Fn04)', newDownloadName()),
    example('Name, invalid', newDownloadName({ invalid: true })),
    example('Folder (Fn04)', newDownloadFolder())))))
}

export const Inactive = {
  render: () => showcase(section({
    title: 'Inactive',
    description: 'While New download sends the document, its fields are inactive: they stay in the Tab order, ' +
      'can\'t be changed, and a message waits until they are active again.'
  }, appearances(() => column(
    example('Name, inactive (Fn05)', newDownloadName({ inactive: true })),
    example('Name left empty, inactive · its message waits', newDownloadName({ invalid: true, inactive: true })),
    example('Folder, inactive (Fn05)', newDownloadFolder({ inactive: true }))))))
}

export const WithASelect = {
  name: 'With a Select',
  render: () => showcase(section({
    title: 'With a Select',
    description: 'The label names the select; picking another option touches the field.'
  }, column(example('Language (PairW1)', language()))))
}

export const WithACodeInput = {
  name: 'With a CodeInput',
  render: () => showcase(section({
    title: 'With a CodeInput',
    description: 'The pairing code with its caption, and with the answer from the cloud when the code didn\'t work: ' +
      'the view passes that message already touched, and focuses the field.'
  }, appearances(() => column(
    example('Pairing code (PairW2)', pairingCode()),
    example('Didn\'t work (PairS2)', pairingCode({ failed: true }))))))
}

export const WithAFolderPicker = {
  name: 'With a FolderPicker',
  render: () => showcase(section({
    title: 'With a FolderPicker',
    description: 'The label names the picker\'s button, so the Folder row lines up with the fields around it. ' +
      'Required shows the mark only: a button has no aria-required. Clicking the label opens the folders, as the button does.'
  }, appearances(() => column(
    example('Vertical', verticalFolder()),
    example('Horizontal, narrow · New download (Fn04)', newDownloadFolder()),
    example('Horizontal, wide · required, with its caption · Configuration editor (Cp02)', configurationFolder()),
    example('Horizontal, wide · invalid', configurationFolder({ invalid: true }))))))
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every layout and state on a dark page. Colours are theme tokens, so the form control follows the appearance.'
  }, sheet(), inUse(), horizontal()))
}
