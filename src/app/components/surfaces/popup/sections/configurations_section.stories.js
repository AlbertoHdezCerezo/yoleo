import { expect, userEvent, waitFor, within } from 'storybook/test'
import { playground } from '../../../../../../.storybook/playground.js'
import { appearances, example, section, showcase } from '../../../../../../.storybook/showcase.js'
import {
  addingASite, configurations, DELETE_FAILS, deletedElsewhere, FOLDERS_FAIL, LIST_FAILS, listed, NEVER_LISTED,
  NEVER_SAVED, opening, SAVE_FAILS, selecting
} from '../../../configurations/configurations_section_stories.js'
import { page, SEVERAL_LAYOUTS, VERSION } from '../../layout_stories.js'
import { LayoutComponent } from '../layout_component.js'
import { ConfigurationsSectionComponent } from './configurations_section_component.js'

export default {
  title: 'Surfaces/Popup/Sections/ConfigurationsSection',
  parameters: { layout: 'fullscreen' }
}

/** What the section keeps for itself: its state, not the layout's. The Playground shows no control for it. */
const OWN_STATE = [
  'phase', 'configurations', 'query', 'draft', 'draftTexts', 'errors', 'saving', 'folders', 'foldersUnavailable',
  'selecting', 'selectedIds', 'confirming', 'batch', 'toastMessage', 'toastVariant', 'status'
]

/** @returns {import('lit-html').TemplateResult} the popup, at its Configurations section */
const popup = () => page(LayoutComponent.render({ values: { section: 'configurations', version: VERSION } }), 'popup')

/**
 * A story of one state: the popup, brought to it by its play function, which waits for the listing at least.
 *
 * @param {object} story
 * @param {string} story.name
 * @param {string} story.description
 * @param {object} [story.context] what configurations() takes
 * @param {((storyContext: { canvasElement: HTMLElement }) => Promise<void>) | null} [story.play] null when the
 *   section never reads the vault
 * @returns {object}
 */
const state = ({ name, description, context = {}, play = ({ canvasElement }) => listed(canvasElement) }) => ({
  name,
  parameters: { applicationContext: configurations(context) },
  render: () => showcase(section({ title: name, description }, example('Popup', popup()))),
  ...(play && { play })
})

export const Overview = {
  parameters: { ...SEVERAL_LAYOUTS, applicationContext: configurations() },
  render: () => showcase(section({
    title: 'Configurations section, in the popup',
    description: 'Where each document is downloaded (UC36–UC40): the default, then a configuration per site, by ' +
      'name. A row opens its editor in place, under it; Add a site opens a new one at the top of the Sites list.'
  }, appearances(() => example('Popup', popup())))),
  play: ({ canvasElement }) => listed(canvasElement, 2)
}

export const Playground = {
  ...playground(ConfigurationsSectionComponent, {
    argTypes: Object.fromEntries(OWN_STATE.map(name => [name, { table: { disable: true } }])),
    frame: (component) => page(component, 'popup')
  }),
  parameters: { applicationContext: configurations() },
  play: ({ canvasElement }) => listed(canvasElement)
}

// --- The list ---------------------------------------------------------------------------------------------------

export const Loading = state({
  name: 'Loading',
  description: 'Until Configurations.List answers, the Sites list is busy. This one never answers.',
  context: { calls: [NEVER_LISTED] },
  play: null
})

export const Loaded = state({
  name: 'Loaded',
  description: 'The default, then the four sites by name, each with its folder, size limit and formats.'
})

export const NoSitesYet = state({
  name: 'No sites yet',
  description: 'The default alone (Cp15): every document goes where it says, and Add a site starts the first.',
  context: { sites: false }
})

export const NoSitesMatch = state({
  name: 'No sites match',
  description: 'A search that leaves no site (Cp14), with Clear search. The default stays: it is never searched.',
  play: async ({ canvasElement }) => {
    const canvas = await listed(canvasElement)
    await userEvent.type(canvas.getByRole('searchbox', { name: 'Search sites' }), 'wikipedia')
    await canvas.findByRole('button', { name: 'Clear search' })
  }
})

export const FailedToList = state({
  name: 'Failed to list',
  description: 'Configurations.List failed: a Blankslate says so, and Try again lists them again.',
  context: { calls: [LIST_FAILS] },
  play: null
})

// --- Editing ----------------------------------------------------------------------------------------------------

export const EditingTheDefault = state({
  name: 'Editing the default',
  description: 'The default opens its editor in place: its folder, size limit and formats, and no Delete.',
  play: async ({ canvasElement }) => { await opening(canvasElement, 'Default') }
})

export const AddingASite = state({
  name: 'Adding a site',
  description: 'Add a site opens a New site row at the top of the Sites list, its editor in the default’s folder.',
  play: async ({ canvasElement }) => { await addingASite(canvasElement) }
})

export const Saved = state({
  name: 'Saved',
  description: 'arxiv.org now takes EPUB too: the editor closes and a Toast says what new downloads do (Cp11).',
  play: async ({ canvasElement }) => {
    const form = within(await opening(canvasElement, 'arxiv.org'))
    await userEvent.click(form.getByRole('checkbox', { name: 'EPUB' }))
    await userEvent.click(form.getByRole('button', { name: 'Save' }))
    await within(canvasElement).findByText('Saved. New downloads from arxiv.org use it.')
  }
})

export const Saving = state({
  name: 'Saving',
  description: 'Until Configurations.Save answers, Save shows a spinner. This one never answers.',
  context: { calls: [NEVER_SAVED] },
  play: async ({ canvasElement }) => {
    const form = within(await opening(canvasElement, 'arxiv.org'))
    await userEvent.click(form.getByRole('checkbox', { name: 'EPUB' }))
    await userEvent.click(form.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(canvasElement.querySelector('form button[type="submit"]').dataset.loading).toBe('true'))
  }
})

export const SaveFailed = state({
  name: 'Save failed',
  description: 'Configurations.Save failed: a danger Toast says so, and the editor keeps what was typed.',
  context: { calls: [SAVE_FAILS] },
  play: async ({ canvasElement }) => {
    const form = within(await opening(canvasElement, 'arxiv.org'))
    await userEvent.click(form.getByRole('checkbox', { name: 'EPUB' }))
    await userEvent.click(form.getByRole('button', { name: 'Save' }))
    await within(canvasElement).findByText('Couldn’t save. Try again.')
  }
})

export const Refused = state({
  name: 'Refused',
  description: 'A new site that already has a configuration, a size of 0 MB and no format (Cp05–Cp08): each field ' +
    'says what is wrong, and the site’s message links to the configuration it has.',
  play: async ({ canvasElement }) => {
    const form = within(await addingASite(canvasElement))
    await userEvent.type(form.getByRole('textbox', { name: 'Site' }), 'arxiv.org')
    await userEvent.click(form.getByRole('switch', { name: 'Size limit' }))
    await userEvent.type(await form.findByRole('textbox', { name: 'Limit in MB' }), '0')
    await userEvent.click(form.getByRole('checkbox', { name: 'PDF' }))
    await userEvent.click(form.getByRole('checkbox', { name: 'EPUB' }))
    await userEvent.click(form.getByRole('button', { name: 'Save' }))
    await within(canvasElement).findByRole('link', { name: 'Edit it instead' })
  }
})

export const FoldersUnavailable = state({
  name: 'Folders unavailable',
  description: 'Folders.List can’t reach the reMarkable cloud (Cp10): the folder picker keeps the current folder ' +
    'and says why it lists none.',
  context: { calls: [FOLDERS_FAIL] },
  play: async ({ canvasElement }) => {
    await opening(canvasElement, 'arxiv.org')
    await within(canvasElement).findByText(/can’t be listed without the reMarkable cloud/)
  }
})

// --- Deleting ---------------------------------------------------------------------------------------------------

export const ConfirmDelete = state({
  name: 'Confirm delete',
  description: 'Delete, in arxiv.org’s editor, asks first (Cp12): Keep it, or Delete.',
  play: async ({ canvasElement }) => {
    const form = within(await opening(canvasElement, 'arxiv.org'))
    await userEvent.click(form.getByRole('button', { name: 'Delete' }))
    await within(canvasElement).findByRole('alertdialog')
  }
})

export const DeleteFailed = state({
  name: 'Delete failed',
  description: 'Configurations.Delete failed: a danger Toast says so, and the site stays.',
  context: { calls: [DELETE_FAILS] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement)
    const form = within(await opening(canvasElement, 'arxiv.org'))
    await userEvent.click(form.getByRole('button', { name: 'Delete' }))
    await userEvent.click(within(await canvas.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }))
    await canvas.findByText('Couldn’t delete. Try again.')
  }
})

export const Selecting = state({
  name: 'Selecting',
  description: 'Select, in the count bar, ticks sites (Cp16): the default hides, and the selection panel floats ' +
    'over the list with its Actions. Escape, or Cancel, leaves select mode.',
  play: async ({ canvasElement }) => { await selecting(canvasElement, ['arxiv.org', 'gutenberg.org']) }
})

export const BatchDone = state({
  name: 'Batch done',
  description: 'Two sites deleted at once, one of them already deleted by another page: BatchStatus says which ' +
    'was not, and why (Cp20).',
  play: async ({ canvasElement }) => {
    const canvas = await selecting(canvasElement, ['arxiv.org', 'gutenberg.org'])
    await deletedElsewhere('gutenberg.org')
    await userEvent.click(canvas.getByRole('button', { name: 'Actions' }))
    await userEvent.click(await canvas.findByRole('menuitem', { name: 'Delete…' }))
    await userEvent.click(await canvas.findByRole('button', { name: 'Delete 2' }))
    // the deletions each write the vault in turn
    await expect(await canvas.findByText(/gutenberg\.org: it was already deleted/, {}, { timeout: 3000 })).toBeVisible()
  }
})
