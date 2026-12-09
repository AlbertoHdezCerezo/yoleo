import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { html } from '../../lib/ui_framework/index.js'
import { BlankslateController } from './blankslate_controller.js'

export default { title: 'Common/Blankslate', parameters: { layout: 'fullscreen' } }

/**
 * A place of the given width that the blank slate fills, never wider than a narrow canvas.
 *
 * @param {unknown} content
 * @param {string} [width] a complete Tailwind width class
 * @returns {import('lit-html').TemplateResult}
 */
const place = (content, width = 'tw:w-[480px]') => html`<div class="${width} tw:max-w-[calc(100vw-6rem)]">${content}</div>`

// The slots of the agreed screens and the sheet. Made-up content only.
const EMPTY_WITHOUT_ACTION = {
  visual: { values: { name: 'download-tray' } },
  heading: 'No downloads yet',
  description: 'Documents you send to your reMarkable show up here, with their progress.'
}
const EMPTY = {
  ...EMPTY_WITHOUT_ACTION,
  primaryAction: { slots: { default: 'New download', leadingVisual: { values: { name: 'plus' } } } }
}
const NO_RESULTS = {
  visual: { values: { name: 'search' } },
  heading: 'No downloads match',
  description: 'Nothing failed with “poster” in its name or link.',
  secondaryAction: 'Clear search and filters'
}
const ERROR = {
  visual: { values: { name: 'cloud-off' } },
  heading: 'Your documents could not load',
  description: 'YoLeo could not reach the reMarkable cloud. Check your connection and try again.',
  primaryAction: { slots: { default: 'Try again', leadingVisual: { values: { name: 'retry' } } } },
  secondaryAction: 'Check connectivity'
}
const NARROW = { heading: 'No notices', description: 'Failures and warnings will appear here.' }
const PANE = {
  visual: { values: { name: 'list' } },
  heading: 'Select a download',
  description: 'Its progress, where it went on your reMarkable and what you can do with it show up here.'
}
const NEW_DOWNLOAD = {
  visual: { values: { name: 'file' } },
  heading: 'Pick a document or paste a link',
  description: 'A PDF or an EPUB from this computer, or a link to one on any website.',
  primaryAction: { slots: { default: 'Pick a document', leadingVisual: { values: { name: 'folder' } } } },
  secondaryAction: 'Paste a link'
}

/**
 * Each kind of blank slate, rendered with its own components every time, so ids never repeat.
 *
 * @param {string} headingTag the level that fits the story's outline
 */
const kinds = (headingTag) => {
  const values = { headingTag }
  return {
    empty: (options = {}) => BlankslateController.render({ border: true, values, ...options, slots: EMPTY }),
    noResults: (options = {}) => BlankslateController.render({ border: true, values, ...options, slots: NO_RESULTS }),
    error: (options = {}) => BlankslateController.render({ variant: 'danger', border: true, values, ...options, slots: ERROR }),
    narrow: (options = {}) => BlankslateController.render({ size: 'narrow', border: true, values, ...options, slots: NARROW }),
    pane: (options = {}) => BlankslateController.render({ size: 'spacious', values, ...options, slots: PANE }),
    newDownload: (options = {}) => BlankslateController.render({ size: 'spacious', values, ...options, slots: NEW_DOWNLOAD })
  }
}

/**
 * A side panel's narrow list, with the blank slate where its notices would be.
 *
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const panel = (content) => html`
  <div class="tw:w-80 tw:max-w-[calc(100vw-6rem)] tw:border tw:border-line tw:bg-surface tw:p-3">${content}</div>`

/**
 * A Manager detail pane: the blank slate fills it, so it has no border.
 *
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const managerPane = (content) => html`
  <div class="tw:w-[560px] tw:max-w-[calc(100vw-6rem)] tw:border tw:border-line tw:bg-page">${content}</div>`

// Under the Overview's group titles (h3), the blank slates' headings are h4.
const overview = () => {
  const { empty, noResults, error, narrow, pane } = kinds('h4')
  return html`
    ${group('Empty · nothing yet', place(empty(), 'tw:w-full'))}
    ${group('No results · one way out', place(noResults(), 'tw:w-full'))}
    ${group('Error · could not load', place(error(), 'tw:w-full'))}
    ${group('Narrow · no visual, inside a panel', panel(narrow()))}
    ${group('Spacious · a Manager pane', place(pane(), 'tw:w-full'))}`
}

export const Overview = {
  render: () => showcase(section({
    title: 'Blankslate',
    description: 'Explains why a place is empty and what to do next: an optional 40px icon, a heading in Literata, ' +
      'an optional muted description and at most one primary and one secondary action.'
  }, appearances(overview)))
}

export const Playground = playground(BlankslateController, {
  args: { slots: EMPTY },
  frame: (blankslate) => place(blankslate)
})

export const Empty = {
  name: 'Empty, first use',
  render: () => {
    const { empty } = kinds('h3')
    return showcase(section({
      title: 'Empty, first use',
      description: 'Nothing is there yet: the heading says so, the description says what will show up, and the primary ' +
        'action starts the first one. As on Dp09.'
    }, examples(
      example('Dp09 · icon, description and a primary action', place(empty())),
      example('Without an action · the description says what to do', place(BlankslateController.render({
        border: true,
        values: { headingTag: 'h3' },
        slots: EMPTY_WITHOUT_ACTION
      }))))))
  }
}

export const NoResults = {
  name: 'No results',
  render: () => {
    const { noResults } = kinds('h3')
    return showcase(section({
      title: 'No results',
      description: 'A search or filter left nothing. The secondary action alone is the way out, not the page\'s main action. ' +
        'As on Dp08.'
    }, examples(example('Dp08 · a secondary action alone', place(noResults())))))
  }
}

export const CouldNotLoad = {
  name: 'Error',
  render: () => {
    const { error } = kinds('h3')
    return showcase(section({
      title: 'Error',
      description: 'Something could not load. The icon turns red and the heading says what went wrong, in words; there is ' +
        'always a way to try again, and a second way forward may sit beside it.'
    }, appearances(() => example('Danger · Try again and Check connectivity', place(error(), 'tw:w-full')))))
  }
}

export const Narrow = {
  name: 'Narrow, no visual',
  render: () => {
    const { narrow } = kinds('h3')
    return showcase(section({
      title: 'Narrow, no visual',
      description: 'At most 360px with smaller type, for a tight panel. Inside the side panel\'s notices it has no icon, ' +
        'as on the sheet; an icon and an action still fit.'
    }, examples(
      example('Narrow · in a 320px panel', panel(narrow())),
      example('Narrow · with an icon and an action', panel(BlankslateController.render({
        size: 'narrow',
        border: true,
        values: { headingTag: 'h3' },
        slots: { ...NARROW, visual: { values: { name: 'bell' } }, secondaryAction: 'Open the settings' }
      }))))))
  }
}

export const Spacious = {
  render: () => {
    const { pane, newDownload } = kinds('h3')
    return showcase(section({
      title: 'Spacious',
      description: 'More room and a larger heading, for a whole view or a Manager pane. It fills the place, so it has no border.'
    }, column(
      example('A Manager detail pane, as Dm10 · nothing selected', managerPane(pane())),
      example('New download in the Manager, as Mx01 · two ways to start', managerPane(newDownload())))))
  }
}

export const WithBorder = {
  name: 'With border',
  render: () => {
    const values = { headingTag: 'h3' }
    return showcase(section({
      title: 'With border',
      description: 'A dashed border sets the blank slate apart inside a list area that has other content around it. ' +
        'None when it fills a view.'
    }, examples(
      example('Border', place(BlankslateController.render({ border: true, values, slots: NO_RESULTS }))),
      example('No border, the default', place(BlankslateController.render({ values, slots: NO_RESULTS }))))))
  }
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => {
    const { empty, noResults, error, narrow, pane } = kinds('h4')
    return showcase(section({
      title: 'Dark',
      description: 'Every kind on a dark page. Colours are theme tokens, so the blank slate follows the appearance.'
    },
    group('Empty', place(empty())),
    group('No results', place(noResults())),
    group('Error', place(error())),
    group('Narrow', panel(narrow())),
    group('Spacious', managerPane(pane()))))
  }
}
