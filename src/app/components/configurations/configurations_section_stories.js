import { expect, userEvent, waitFor, within } from 'storybook/test'
import { ConnectivityCheckManager } from '../../managers/cloud/connectivity_check_manager.js'
import { DeleteManager } from '../../managers/configurations/delete_manager.js'
import { ListManager } from '../../managers/configurations/list_manager.js'
import { SaveManager } from '../../managers/configurations/save_manager.js'
import { ListManager as FoldersListManager } from '../../managers/folders/list_manager.js'
import { DownloadConfiguration } from '../../models/download_configuration.js'
import { BaseApi } from '../../../lib/remarkable_cloud/base_api/base_api.js'

/**
 * What the surfaces' Configurations section stories share: the boards'
 * configurations in the story's vault, the cloud the story answers itself,
 * and the steps a play function takes to bring a section to a state.
 */

const MEGABYTE = 1_000_000

/** @returns {DownloadConfiguration[]} the boards' default and four sites, as the vault is seeded with them */
const boards = () => [
  new DownloadConfiguration({ kind: 'default', folderPath: '/YoLeo' }),
  new DownloadConfiguration({ kind: 'site', site: 'arxiv.org', folderPath: '/YoLeo/Papers', acceptedFormats: ['pdf'] }),
  new DownloadConfiguration({ kind: 'site', site: 'gutenberg.org', folderPath: '/Books', acceptedFormats: ['epub'] }),
  new DownloadConfiguration({
    kind: 'site',
    site: 'proceedings.neurips.cc',
    folderPath: '/YoLeo/Conferences/NeurIPS/Papers to read/2026',
    acceptedFormats: ['pdf'],
    sizeLimit: 20 * MEGABYTE
  }),
  new DownloadConfiguration({ kind: 'site', site: 'example-corp.com', folderPath: '/Work/Reports', sizeLimit: 50 * MEGABYTE })
]

/** The folders on the story's reMarkable, by the id of the folder they are in; `null` is the top level. */
const FOLDERS = new Map([
  [null, [
    { id: 'books', name: 'Books', path: '/Books', hasChildren: false },
    { id: 'work', name: 'Work', path: '/Work', hasChildren: true },
    { id: 'yoleo', name: 'YoLeo', path: '/YoLeo', hasChildren: true }
  ]],
  ['work', [{ id: 'reports', name: 'Reports', path: '/Work/Reports', hasChildren: false }]],
  ['yoleo', [
    { id: 'conferences', name: 'Conferences', path: '/YoLeo/Conferences', hasChildren: false },
    { id: 'papers', name: 'Papers', path: '/YoLeo/Papers', hasChildren: false }
  ]]
])

/** `Configurations.List` never answers: the section stays loading. */
export const NEVER_LISTED = [ListManager, () => new Promise(() => {})]

/** `Configurations.List` fails, as when the vault can't be read. */
export const LIST_FAILS = [ListManager, async () => { throw new Error('The story’s vault can’t be read') }]

/** `Configurations.Save` never answers: the editor stays saving. */
export const NEVER_SAVED = [SaveManager, () => new Promise(() => {})]

/** `Configurations.Save` fails, as when the vault can't be written. */
export const SAVE_FAILS = [SaveManager, async () => { throw new Error('The story’s vault can’t be written') }]

/** `Configurations.Delete` fails, as when the vault can't be written. */
export const DELETE_FAILS = [DeleteManager, async () => { throw new Error('The story’s vault can’t be written') }]

/** `Folders.List` fails: the reMarkable cloud can't be reached. */
export const FOLDERS_FAIL = [FoldersListManager, async () => { throw new BaseApi.CloudError('The story has no cloud') }]

/**
 * A story's `parameters.applicationContext`: the boards' configurations in
 * its vault, a connected cloud, and the folders on its reMarkable.
 *
 * @param {object} [options]
 * @param {'popup' | 'sidePanel' | 'manager'} [options.sender] the page the section runs in
 * @param {boolean} [options.sites] whether the boards' sites are seeded, or the default alone
 * @param {Array<[object, Function]>} [options.calls] page managers the story answers otherwise
 * @returns {object}
 */
export const configurations = ({ sender = 'popup', sites = true, calls = [] } = {}) => ({
  sender,
  seed: (fixtures) => { fixtures.configurations = sites ? boards() : boards().slice(0, 1) },
  calls: () => new Map([
    [ConnectivityCheckManager, async () => 'connected'],
    [FoldersListManager, async ({ parentId }) => FOLDERS.get(parentId) ?? []],
    ...calls
  ])
})

// --- Steps a play function takes ------------------------------------------------------------------------------------

/**
 * Waits for the sections in the story to list their configurations. Every story that shows a section waits so: a
 * list still reading the vault when the story ends would hold the vault its cleanup deletes.
 *
 * @param {HTMLElement} canvasElement
 * @param {number} [sections] how many sections the story shows
 * @returns {Promise<object>} queries over the story, once each section shows its default's row
 */
export const listed = async (canvasElement, sections = 1) => {
  const canvas = within(canvasElement)
  await waitFor(() => expect(canvas.getAllByRole('button', { name: /^Default\b/ })).toHaveLength(sections))
  return canvas
}

/**
 * @param {HTMLElement} canvasElement
 * @returns {Promise<HTMLFormElement>} the configuration editor, once it shows
 */
const editor = async (canvasElement) => {
  await waitFor(() => expect(canvasElement.querySelector('form')).not.toBeNull())
  return canvasElement.querySelector('form')
}

/**
 * Opens a configuration's editor by its row's title.
 *
 * @param {HTMLElement} canvasElement
 * @param {string} name "Default", or a site
 * @returns {Promise<HTMLFormElement>}
 */
export const opening = async (canvasElement, name) => {
  const canvas = await listed(canvasElement)
  const escaped = name.replaceAll('.', '\\.')
  await userEvent.click(canvas.getByRole('button', { name: new RegExp(`^${escaped}\\b`) }))
  return editor(canvasElement)
}

/**
 * Starts a new site's editor.
 *
 * @param {HTMLElement} canvasElement
 * @returns {Promise<HTMLFormElement>}
 */
export const addingASite = async (canvasElement) => {
  const canvas = await listed(canvasElement)
  await userEvent.click(canvas.getAllByRole('button', { name: 'Add a site' })[0])
  return editor(canvasElement)
}

/**
 * Starts select mode and ticks the sites given.
 *
 * @param {HTMLElement} canvasElement
 * @param {string[]} sites
 * @returns {Promise<object>} queries over the story
 */
export const selecting = async (canvasElement, sites) => {
  const canvas = await listed(canvasElement)
  await userEvent.click(canvas.getByRole('button', { name: 'Select' }))
  await sites.reduce(async (previous, site) => {
    await previous
    await userEvent.click(await canvas.findByRole('checkbox', { name: `Select ${site}` }))
  }, Promise.resolve())
  return canvas
}

/**
 * Deletes a site's configuration behind the section's back, as another page would.
 *
 * @param {string} site
 * @returns {Promise<void>}
 */
export const deletedElsewhere = async (site) => {
  await (await DownloadConfiguration.forSite(site)).destroy()
}
