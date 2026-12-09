import { IDBFactory } from 'fake-indexeddb'
import { html } from 'lit-html'
import { playground } from '../../../../.storybook/playground.js'
import { DownloadConfiguration } from '../../models/download_configuration.js'
import { BaseModel } from '../../../lib/models/index.js'
import { Database } from '../../../lib/storage/index.js'
import { appearances, column, example, section, showcase } from '../../../../.storybook/showcase.js'
import { PickerFolder } from '../../../lib/ui_framework/components/folder_picker_component.js'
import { HeadingComponent } from '../../../lib/ui_framework/components/heading_component.js'
import { LinkComponent } from '../../../lib/ui_framework/components/link_component.js'
import { ListComponent } from '../../../lib/ui_framework/components/list_component.js'
import { SidePanelPinnedAreaComponent } from '../layout/side_panel_pinned_area_component.js'
import { ConfigurationEditorComponent } from './configuration_editor_component.js'

export default { title: 'Configurations/ConfigurationEditor', parameters: { layout: 'fullscreen' } }

const VALUES = { sizeLimitLabel: 'Size limit', noLimitText: 'No limit', unitText: 'MB', formatsLabel: 'Formats' }
const SITE_CAPTION = 'Applies to links on this site and its subdomains.'
const NOT_A_SITE = 'Enter a website, like example.org.'
const WRONG_SIZE = 'Enter a size above 0 MB.'
const NO_FORMAT = 'Choose at least one format.'
const NOT_CONNECTED = 'YoLeo can\'t reach your reMarkable, so it can\'t list its folders.'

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

/**
 * The Site field, with the message the view passes while it is wrong: shown as after saving.
 *
 * @param {string} site
 * @param {unknown} [message] the danger message's words
 * @returns {object}
 */
const siteField = (site, message) => ({
  invalid: Boolean(message),
  values: message ? { touched: true } : {},
  slots: {
    label: 'Site',
    caption: SITE_CAPTION,
    textInput: { size: 'small', values: { value: site, placeholder: 'example.org' } },
    validation: message ? { variant: 'danger', slots: { default: message } } : null
  }
})

/**
 * The Folder field: the folder picker's button, opened by the view, or unable to list the folders while not connected.
 *
 * @param {{ id?: string, path?: string, open?: boolean, unavailable?: boolean }} [options]
 * @returns {object}
 */
const folderField = ({ id = 'yoleo-papers', path = '/YoLeo/Papers', open = false, unavailable = false } = {}) => ({
  slots: {
    label: 'Folder',
    folderPicker: {
      unavailable,
      values: { path, selectedId: id, open, treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
      props: { folders: folders() },
      slots: { hint: 'Only folders are listed, never your documents.', unavailableMessage: unavailable ? NOT_CONNECTED : null }
    }
  }
})

const sizeLimitInput = (value = '20', invalid = false) => ({ invalid, values: { value, label: 'Limit in MB', inputmode: 'numeric' } })

/**
 * The two formats, side by side, with the group's message when neither is chosen.
 *
 * @param {{ pdf?: boolean, epub?: boolean }} [checked]
 * @returns {object}
 */
const formats = ({ pdf = true, epub = true } = {}) => ({
  slots: {
    checkboxes: [
      { values: { checked: pdf, value: 'pdf' }, slots: { default: 'PDF' } },
      { values: { checked: epub, value: 'epub' }, slots: { default: 'EPUB' } }
    ],
    validation: pdf || epub ? null : { variant: 'danger', slots: { default: NO_FORMAT } }
  }
})

const submit = (inactive = false) => ({ inactive, slots: { default: 'Save' } })
const CANCEL = { slots: { default: 'Cancel' } }
const DELETE = { slots: { default: 'Delete', leadingVisual: { values: { name: 'trash' } } } }

/**
 * The editor's render() arguments: the default, named by `title`, with every part the view may change passed in
 * `slots`. A site gets its Site field, and Delete once saved.
 *
 * @param {object} [options] the editor's variants, the id of the title that names it, and the slots that differ
 * @returns {object}
 */
const options = ({ title, slots = {}, ...variants } = {}) => {
  const site = variants.kind === 'site'
  return {
    ...variants,
    values: VALUES,
    aria: title ? { labelledby: title } : {},
    slots: {
      site: site ? siteField('arxiv.org') : null,
      folder: folderField(site ? {} : { id: 'yoleo', path: '/YoLeo' }),
      sizeLimit: { values: { checked: Boolean(variants.sizeLimited) } },
      sizeLimitInput: sizeLimitInput(),
      formats: site ? formats({ epub: false }) : formats(),
      submit: submit(),
      cancel: CANCEL,
      delete: site ? DELETE : null,
      ...slots
    }
  }
}

/**
 * The place's own title, which names the editor under it.
 *
 * @param {string} id
 * @param {string} words
 * @returns {unknown}
 */
const title = (id, words) => HeadingComponent.render({ id, tag: 'h3', size: 'xsmall', slots: { default: words } })

/**
 * A titled editor, as each place shows it.
 *
 * @param {string} id the title's id
 * @param {string} words the title
 * @param {object} [args] the editor's options
 * @returns {import('lit-html').TemplateResult}
 */
const titled = (id, words, args = {}) => html`
  <div class="tw:flex tw:flex-col tw:gap-4">${title(id, words)}${ConfigurationEditorComponent.render(options({ ...args, title: id }))}</div>`

/**
 * Content at a surface's width, never wider than a narrow canvas. Width classes are passed written out in full, so
 * Tailwind generates them.
 *
 * @param {string} width a `tw:w-[…]` class
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const box = (width, content) => html`<div class="${width} tw:max-w-[calc(100vw-6rem)]">${content}</div>`

/** A card at the popup's width without its rail (480px with a 56px rail), as the examples sit on the page colour. */
const card = content => box('tw:w-[424px]', html`<div class="tw:border tw:border-line tw:bg-surface tw:px-8 tw:pt-6 tw:pb-7">${content}</div>`)

// Cp03: the popup's Configurations list, its row for arxiv.org opened in place with the editor in it.
const popupRow = id => box('tw:w-[424px]', html`
  <div class="tw:border tw:border-line tw:bg-page">
    ${ListComponent.render({
      aria: { label: 'Configurations' },
      slots: {
        items: [{
          id,
          values: { interactive: true, expandable: true, expanded: true },
          slots: {
            default: 'arxiv.org',
            leadingVisual: { values: { name: 'globe' } },
            trailingVisual: { values: { name: 'chevron-down' } },
            extra: html`<div class="tw:pt-3">${ConfigurationEditorComponent.render(options({ kind: 'site', title: `${id}-title` }))}</div>`
          }
        }]
      }
    })}
  </div>`)

// Cs02: the side panel's pinned area, 400px wide, with the default's editor under its title.
const pinned = id => box('tw:w-[400px]', SidePanelPinnedAreaComponent.render({
  slots: {
    eyebrow: 'Editing',
    close: { values: { label: 'Close the editor' } },
    default: titled(`${id}-title`, 'Default')
  }
}))

// Cm02: the Manager's detail pane, the editor stopping at 520px.
const managerPane = id => box('tw:w-[640px]', html`
  <div class="tw:flex tw:flex-col tw:gap-6 tw:border tw:border-line tw:bg-surface tw:px-10 tw:pt-8 tw:pb-10">
    <div class="tw:max-w-[520px]">${titled(`${id}-title`, 'arxiv.org', { kind: 'site' })}</div>
  </div>`)

// A form is a landmark named by its title, and axe wants every landmark's name to be unique on the page. A view
// shows one editor, so the names repeat only because these stories put several editors side by side.
const SEVERAL_FORMS = { a11y: { config: { rules: [{ id: 'landmark-unique', enabled: false }] } } }

// Tree's exception (see tree.stories.js), for the open folder picker: an open item is named by its label only, as the
// APG tree view asks, which axe's label-content-name-mismatch reads as a name that leaves out its children's text.
const OPEN_ITEMS_NAMED_BY_LABEL = { id: 'label-content-name-mismatch', selector: '*:not([role="treeitem"][aria-expanded="true"])' }

export const Overview = {
  parameters: SEVERAL_FORMS,
  render: () => showcase(section({
    title: 'ConfigurationEditor',
    description: 'The form for the default configuration or a site\'s: the Site field for a site, the Folder, the Size ' +
      'limit and the Formats, every label in one 96px column, then Save, Cancel and, for a saved site, Delete.'
  }, appearances(appearance => column(
    example('The default (Cp02)', card(titled(`overview-default-${appearance}`, 'Default'))),
    example('A saved site (Cp03)', card(titled(`overview-site-${appearance}`, 'arxiv.org', { kind: 'site' })))))))
}

const { values: _, ...playgroundArgs } = options({ kind: 'site' })
const playgroundStory = playground(ConfigurationEditorComponent, {
  // the values by name, so each gets its control
  args: { ...VALUES, ...playgroundArgs },
  // the slots hold PickerFolders, not data the Controls panel can edit; submissions is the editor's own
  argTypes: { slots: { table: { disable: true } }, aria: { table: { disable: true } }, submissions: { table: { disable: true } } },
  frame: component => card(component)
})

// The Site field and Delete follow the kind, so switching it never breaks a rule; the switch follows sizeLimited.
export const Playground = {
  ...playgroundStory,
  render: args => playgroundStory.render({
    ...args,
    slots: {
      ...args.slots,
      site: args.kind === 'site' ? siteField('arxiv.org') : null,
      delete: args.kind === 'site' ? DELETE : null,
      sizeLimit: { values: { checked: Boolean(args.sizeLimited) } }
    }
  })
}

export const Kinds = {
  parameters: SEVERAL_FORMS,
  render: () => showcase(section({
    title: 'Kinds',
    description: 'The default has no Site field and can\'t be deleted; a site starts with its Site field, and gets ' +
      'Delete, at the end of the buttons, once saved.'
  }, column(
    example('The default · no limit (Cp02)', card(titled('kinds-default', 'Default'))),
    example('A saved site · up to 20 MB (Cp03)', card(titled('kinds-site', 'arxiv.org', { kind: 'site', sizeLimited: true }))),
    example('A new site · no Delete (Cp04)', card(titled('kinds-new', 'New site', {
      kind: 'site',
      slots: { site: siteField(''), folder: folderField({ id: 'yoleo', path: '/YoLeo' }), formats: formats(), delete: null }
    }))))))
}

export const Messages = {
  parameters: { a11y: { config: { rules: [...SEVERAL_FORMS.a11y.config.rules, OPEN_ITEMS_NAMED_BY_LABEL] } } },
  render: () => showcase(
    section({
      title: 'Choosing a folder (Cp09)',
      description: 'The Folder field is the folder picker: pressed, the folders open under it, on the chosen one.'
    }, example('Open · opened by the view with open: true', html`<div class="tw:min-h-[520px]">${card(titled('messages-folder', 'arxiv.org', {
      kind: 'site',
      slots: { folder: folderField({ open: true }) }
    }))}</div>`)),
    section({
      title: 'Messages',
      description: 'What the view says while a value is wrong, under the field it is about; Save stays focusable but ' +
        'inactive until it is right. The Site field\'s message shows once the field is left or the form saved.'
    }, column(
      example('The site already has one (Cp05)', card(titled('messages-taken', 'New site', {
        kind: 'site',
        slots: {
          site: siteField('arxiv.org', html`arxiv.org already has a configuration. ${LinkComponent.render({ attributes: { href: '#arxiv-org' }, slots: { default: 'Edit it' } })}`),
          delete: null,
          submit: submit(true)
        }
      }))),
      example('Not a site (Cp06)', card(titled('messages-not-a-site', 'New site', {
        kind: 'site',
        slots: { site: siteField('arxiv.org/pdf', NOT_A_SITE), delete: null, submit: submit(true) }
      }))),
      example('Wrong size (Cp07)', card(titled('messages-size', 'arxiv.org', {
        kind: 'site',
        sizeLimited: true,
        slots: {
          sizeLimitInput: sizeLimitInput('0', true),
          sizeLimitValidation: { variant: 'danger', slots: { default: WRONG_SIZE } },
          submit: submit(true)
        }
      }))),
      example('No format (Cp08)', card(titled('messages-format', 'Default', {
        slots: { formats: formats({ pdf: false, epub: false }), submit: submit(true) }
      }))),
      example('Not connected (Cp10)', card(titled('messages-not-connected', 'Default', {
        slots: { folder: folderField({ id: 'yoleo', path: '/YoLeo', unavailable: true }) }
      }))))))

}

export const Surfaces = {
  parameters: SEVERAL_FORMS,
  render: () => showcase(section({
    title: 'Surfaces',
    description: 'The same editor in each place: the place gives the padding, the width and the title above it.'
  }, column(
    example('In a popup row · 480px (Cp03)', popupRow('surfaces-popup')),
    example('In the side panel\'s pinned area · 400px (Cs02)', pinned('surfaces-side-panel')),
    example('In a Manager pane · up to 520px (Cm02)', managerPane('surfaces-manager')))))
}

/** The words a view passes optionsFor, with each rule's message keyed by its name. */
const WORDS = {
  site: { label: 'Site', caption: SITE_CAPTION, placeholder: 'example.org' },
  folder: { label: 'Folder', hint: 'Only folders are listed, never your documents.', treeLabel: 'Folders on your reMarkable', loadingText: 'Loading folders' },
  sizeLimit: { label: 'Size limit', noLimit: 'No limit', unit: 'MB', inputLabel: 'Limit in MB' },
  formats: { label: 'Formats', pdf: 'PDF', epub: 'EPUB' },
  buttons: { save: 'Save', cancel: 'Cancel', delete: 'Delete' },
  errors: {
    required: 'Choose a folder.',
    type: 'Enter a number.',
    siteIsAHostName: NOT_A_SITE,
    siteIsRequiredForSites: NOT_A_SITE,
    siteIsUnique: html`arxiv.org already has a configuration. ${LinkComponent.render({ attributes: { href: '#arxiv-org' }, slots: { default: 'Edit it' } })}`,
    folderPathIsAbsolute: 'Choose a folder from the top of your reMarkable.',
    folderPathHasNoEmptyName: 'Every folder needs a name.',
    sizeLimitIsPositive: WRONG_SIZE,
    acceptedFormatsAreSupported: NO_FORMAT,
    acceptedFormatsAreNotEmpty: NO_FORMAT
  }
}

/**
 * Builds and saves each configuration in a vault of the story's own, in memory, as the Configurations view will find
 * them; the last is refused, since arxiv.org has one already and 0 MB is no size.
 *
 * @returns {Promise<{ configurations: Record<string, DownloadConfiguration> }>}
 */
const savedConfigurations = async () => {
  // the vault every model uses in this Storybook tab from now on: a story that reads models sets its own
  BaseModel.useDatabase(await Database.open({ version: 1, stores: ['downloadConfigurations'], indexedDB: new IDBFactory() }))
  const saved = async (values) => {
    const configuration = new DownloadConfiguration(values)
    await configuration.save()
    return configuration
  }
  return {
    configurations: {
      default: await saved({ kind: 'default', folderPath: '/YoLeo' }),
      limited: await saved({ kind: 'site', site: 'arxiv.org', folderPath: '/YoLeo/Papers', sizeLimit: 20_000_000 }),
      someFormats: await saved({ kind: 'site', site: 'example.org', folderPath: '/Books', acceptedFormats: ['epub'] }),
      failed: await saved({ kind: 'site', site: 'arxiv.org', folderPath: '/Papers', sizeLimit: 0 })
    }
  }
}

/**
 * A titled editor drawn from a configuration through optionsFor.
 *
 * @param {string} id the title's id
 * @param {string} words the title
 * @param {DownloadConfiguration} configuration
 * @param {object} [values] the editor's values beyond optionsFor's
 * @returns {import('lit-html').TemplateResult}
 */
const fromModel = (id, words, configuration, values = {}) => {
  const options = ConfigurationEditorComponent.optionsFor(configuration, { words: WORDS, folders: folders() })
  return card(html`<div class="tw:flex tw:flex-col tw:gap-4">${title(id, words)}${ConfigurationEditorComponent.render({
    ...options,
    aria: { labelledby: id },
    values: { ...options.values, ...values }
  })}</div>`)
}

export const FromTheModel = {
  name: 'From the model',
  parameters: SEVERAL_FORMS,
  loaders: [savedConfigurations],
  render: (_, { loaded: { configurations } }) => showcase(section({
    title: 'From the model',
    description: 'Each editor is drawn from a DownloadConfiguration with optionsFor: its kind, site, folder, size ' +
      'limit in MB and formats fill the fields, and its errors, after a failed save, mark the fields they are about.'
  }, column(
    example('The default · every format, no limit', fromModel('model-default', 'Default', configurations.default)),
    example('A site with a limit · 20,000,000 bytes is 20 MB', fromModel('model-limited', 'arxiv.org', configurations.limited)),
    example('A site with some formats · EPUB only', fromModel('model-formats', 'example.org', configurations.someFormats)),
    // submissions: as after pressing Save, so the Site field's message shows too
    example('A site whose save failed · siteIsUnique and sizeLimitIsPositive (Cp05, Cp07)',
      fromModel('model-failed', 'New site', configurations.failed, { submissions: 1 }))
  )))
}
