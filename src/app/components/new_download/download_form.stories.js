import { html, render } from 'lit-html'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../../../.storybook/showcase.js'
import { EyebrowComponent } from '../../../lib/ui_framework/components/eyebrow_component.js'
import { PickerFolder } from '../../../lib/ui_framework/components/folder_picker_component.js'
import { LinkComponent } from '../../../lib/ui_framework/components/link_component.js'
import { DownloadFormComponent } from './download_form_component.js'
import { WidgetCardComponent } from './widget_card_component.js'

export default { title: 'NewDownload/DownloadForm', parameters: { layout: 'fullscreen' } }

const TITLE = 'Attention Is All You Need'
const PREVIEW = {
  values: { title: TITLE, facts: ['PDF', '2.2 MB', '15 pages'], site: 'arxiv.org', readingLabel: 'Reading the document…' }
}
const MANAGER_DETAILS = {
  slots: {
    items: [
      { slots: { term: 'File', default: '1706.03762v7.pdf' } },
      { slots: { term: 'Author', default: 'Vaswani et al.' } }
    ]
  }
}
const GIVE_A_NAME = 'Give the document a name.'
const NOT_CONNECTED = 'Not connected to the reMarkable cloud: YoLeo sends it when it’s back.'
const CLOSE_THE_WINDOW = 'You can close this window: YoLeo carries on and tells you when it’s on your reMarkable.'
const KEEP_READING = 'You can keep reading: YoLeo carries on and tells you when it’s on your reMarkable.'

/** @returns {PickerFolder[]} My files › Books, Papers, YoLeo › Papers, all listed, so nothing waits for a view */
const folders = () => [new PickerFolder({
  id: 'root',
  name: 'My files',
  path: '/',
  children: [
    new PickerFolder({ id: 'books', name: 'Books', path: '/Books', children: [] }),
    new PickerFolder({ id: 'papers', name: 'Papers', path: '/Papers', children: [] }),
    new PickerFolder({
      id: 'yoleo',
      name: 'YoLeo',
      path: '/YoLeo',
      children: [new PickerFolder({ id: 'yoleo-papers', name: 'Papers', path: '/YoLeo/Papers', children: [] })]
    })
  ]
})]

/** The Name row: the name editable in place, with the message the view passes while it is empty. */
const nameField = (name = TITLE) => ({
  layout: 'horizontal',
  labelWidth: 'narrow',
  invalid: name === '',
  slots: {
    label: 'Name',
    textInput: { variant: 'inPlace', values: { value: name } },
    validation: name === '' ? { variant: 'danger', slots: { default: GIVE_A_NAME } } : null
  }
})

/** The Folder row: the folder picker's button, /YoLeo or another folder. */
const folderField = ({ id = 'yoleo', path = '/YoLeo' } = {}) => ({
  layout: 'horizontal',
  labelWidth: 'narrow',
  slots: {
    label: 'Folder',
    folderPicker: {
      values: { path, selectedId: id, treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
      props: { folders: folders() },
      slots: { hint: 'Only folders are listed, never your documents.' }
    }
  }
})

/** The two folder flags (Fn26, Wx08), the first one checked. */
const flags = (site = 'arxiv.org') => ({
  slots: {
    checkboxes: [
      { values: { checked: true }, slots: { default: `Always use this folder for ${site}` } },
      { slots: { default: 'Make it the default folder' } }
    ]
  }
})

// The checks, with the words of their boards. The sentence with a link is a getter, so each form renders a Link of its own.
const SENT_BEFORE = { slots: { title: 'You sent this before', default: 'On 12 November 2026, to /YoLeo/Papers.' } }
const TOO_LARGE = {
  tone: 'danger',
  slots: {
    title: 'Larger than your limit for arxiv.org',
    get default () {
      return html`48 MB; the limit is 20 MB. ${LinkComponent.render({ attributes: { href: '#configurations' }, slots: { default: 'Change it in Configurations' } })}`
    }
  }
}
const COULD_NOT_READ = {
  tone: 'danger',
  slots: { title: 'Couldn’t read the document', default: 'The website answered “not found” (404). Check the link, or try again later.' }
}
const checks = (...items) => ({ values: { label: 'Things to check' }, slots: { checks: items } })

const outcome = (sentence = CLOSE_THE_WINDOW) => ({
  slots: {
    title: 'Download started',
    details: {
      slots: {
        items: [
          { slots: { term: 'Name', default: TITLE } },
          { slots: { term: 'Folder', default: '/YoLeo' } }
        ]
      }
    },
    default: sentence,
    follow: 'Follow it in YoLeo'
  }
})

const submit = (label = 'Download to reMarkable') => ({ values: { loadingAnnouncement: 'Starting the download' }, slots: { default: label } })

/**
 * The form's render() arguments: ready in the popup, with every part the view may add passed in `slots`.
 *
 * @param {object} [options] the form's variants, and the slots that differ
 * @returns {object}
 */
const options = ({ slots = {}, ...variants } = {}) => ({
  ...variants,
  slots: {
    preview: variants.surface === 'manager' ? { ...PREVIEW, slots: { details: MANAGER_DETAILS } } : PREVIEW,
    name: nameField(),
    folder: folderField(),
    submit: submit(),
    outcome: outcome(variants.surface === 'widget' ? KEEP_READING : CLOSE_THE_WINDOW),
    ...slots
  }
})

// A form is a landmark named by the document's title, and axe wants every landmark's name to be unique on the page.
// A view shows one form, so the names repeat only because these stories put several forms side by side.
const SEVERAL_FORMS = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } }

const form = (args = {}) => DownloadFormComponent.render(options(args))

/**
 * Content at a surface's width, never wider than a narrow canvas. Width
 * classes are passed written out in full, so Tailwind generates them.
 *
 * @param {string} width a `tw:w-[…]` class
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const box = (width, content) => html`<div class="${width} tw:max-w-[calc(100vw-6rem)]">${content}</div>`

// The extension's panels without their rail: the popup is 480px wide with a 56px rail (Fn04); the side panel 400px.
const popup = content => box('tw:w-[424px]', html`<div class="tw:border tw:border-line tw:bg-surface tw:px-8 tw:pt-6 tw:pb-7">${content}</div>`)
const sidePanel = content => box('tw:w-[344px]', html`<div class="tw:border tw:border-line tw:bg-surface tw:px-6 tw:pt-6 tw:pb-7">${content}</div>`)

// Mx04: the Manager's New download pane, the form under the pane's eyebrow.
const managerPane = content => box('tw:w-[720px]', html`
  <div class="tw:flex tw:flex-col tw:gap-7 tw:border tw:border-line tw:bg-page tw:px-10 tw:pt-6 tw:pb-8">
    ${EyebrowComponent.render({ slots: { default: 'Paste a link' } })}
    ${content}
  </div>`)

// Wx05: the link widget's card, with the form in it; the card sets the form's widget surface.
const WIDGET_CARD_MENU = { slots: { groups: [{ slots: { items: [{ slots: { default: 'Open YoLeo' } }] } }] } }
const widgetCard = (args = {}) => WidgetCardComponent.render({
  values: { label: 'YoLeo', title: 'Send to reMarkable', menuLabel: 'More', closeLabel: 'Close' },
  slots: { menu: WIDGET_CARD_MENU, form: options({ ...args, surface: 'widget' }) }
})

/**
 * New download in the popup, with the view stood in for: sending checks the name, then the download starts and,
 * a moment later, the outcome takes the form's place. The form decides when the name's message shows and moves
 * focus to the field.
 *
 * @returns {HTMLDivElement}
 */
const tryIt = () => {
  const container = document.createElement('div')
  const state = { name: TITLE, phase: 'ready' }
  const draw = () => render(popup(DownloadFormComponent.render(options({ phase: state.phase, slots: { name: nameField(state.name) } }))), container)
  container.addEventListener('input', ({ target }) => {
    state.name = target.value
    draw()
  })
  container.addEventListener('submit', () => {
    if (state.name === '' || state.phase !== 'ready') return
    state.phase = 'starting'
    draw()
    setTimeout(() => {
      state.phase = 'started'
      draw()
    }, 1500)
  })
  draw()
  return container
}

export const Overview = {
  parameters: SEVERAL_FORMS,
  render: () => showcase(section({
    title: 'DownloadForm',
    description: 'The one form that sends a document: what YoLeo read, the Name and Folder fields, what to check, ' +
      'and the button. The same form in New download and the link widget; only its spacing and the preview\'s size change.'
  }, appearances(() => column(
    example('Ready · popup (Fn04)', popup(form())),
    example('Ready · widget card (Wx05)', widgetCard())))))
}

export const Playground = playground(DownloadFormComponent, {
  args: options(),
  // the slots hold PickerFolders and getters, not data the Controls panel can edit; submissions is the form's own
  argTypes: { slots: { table: { disable: true } }, submissions: { table: { disable: true } } },
  frame: component => popup(component)
})

export const Phases = {
  parameters: SEVERAL_FORMS,
  render: () => showcase(
    section({
      title: 'Phases',
      description: 'Reading shows the preview alone; ready, the whole form; starting, the button loading and the fields ' +
        'inactive (Fn05); started, the outcome in the form\'s place.'
    }, column(
      example('Reading (Fn03)', popup(form({ phase: 'reading' }))),
      example('Ready (Fn04)', popup(form())),
      example('Starting (Fn05)', popup(form({ phase: 'starting' }))),
      example('Started (Fn06)', popup(form({ phase: 'started' }))))),
    section({
      title: 'Try it',
      description: 'Send it: the download starts, then the outcome replaces the form. Empty the name first and send: ' +
        'its message shows and focus moves to it (Fn19).'
    }, example('New download, with a stand-in view', tryIt())))
}

export const Checks = {
  parameters: SEVERAL_FORMS,
  render: () => showcase(section({
    title: 'Checks',
    description: 'What the view adds under the fields: the things to check, the "not connected" note, and the two flags ' +
      'when the chosen folder isn\'t the usual one. A blocking check turns the button to "Try again", in the default variant.'
  }, appearances(() => column(
    example('Sent before · "Download again" (Fn15)', popup(form({ slots: { checks: checks(SENT_BEFORE), submit: submit('Download again') } }))),
    example('Larger than the limit', popup(form({ slots: { checks: checks(TOO_LARGE) } }))),
    example('A blocking error · "Try again" (Fn13)', popup(form({ blocked: true, slots: { checks: checks(COULD_NOT_READ), submit: submit('Try again') } }))),
    example('Not connected (Fn07)', popup(form({ slots: { note: { variant: 'attention', slots: { default: NOT_CONNECTED } } } }))),
    example('The folder flags (Fn26)', popup(form({
      slots: { folder: folderField({ id: 'yoleo-papers', path: '/YoLeo/Papers' }), flags: flags() }
    }))),
    example('The name left empty, after sending (Fn19)', popup(form({ slots: { name: { ...nameField(''), values: { touched: true } } } })))))))
}

export const Surfaces = {
  parameters: SEVERAL_FORMS,
  render: () => showcase(section({
    title: 'Surfaces',
    description: 'In the extension\'s panels the parts sit 28px apart, under a medium preview; the Manager shows the ' +
      'large preview with its details and keeps the fields in a 440px column (Mx04); the widget\'s card is tighter, 16px ' +
      'apart under a small preview (Wx05, Wx08).'
  }, column(
    example('Popup · 480px (Fn04)', popup(form())),
    example('Side panel · 400px', sidePanel(form({ surface: 'sidePanel' }))),
    example('Manager pane (Mx04)', managerPane(form({ surface: 'manager' }))),
    example('Widget card · ready (Wx05)', widgetCard()),
    example('Widget card · the folder flags (Wx08)', widgetCard({
      slots: { folder: folderField({ id: 'yoleo-papers', path: '/YoLeo/Papers' }), flags: flags('journal.example.org') }
    })))))
}
