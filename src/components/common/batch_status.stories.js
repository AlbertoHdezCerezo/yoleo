import { html } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import BatchStatus from './batch_status_controller.js'
import List from './list_controller.js'
import StateLabel from './state_label.js'

export default { title: 'Common/BatchStatus', parameters: { layout: 'fullscreen' } }

const succeeded = StateLabel.forOutcome('succeeded')
const couldNot = StateLabel.forOutcome('failed')

// The surfaces' list widths, capped by the window: an example shrinks to its content. Overview's halves sit side by
// side, so they also fit half the window.
const POPUP = 'tw:w-[min(480px,calc(100vw-3rem))]'
const SIDE_PANEL = 'tw:w-[min(400px,calc(100vw-3rem))]'
// the Manager's list column is as wide as the popup
const MANAGER = 'tw:w-[min(480px,calc(100vw-3rem))]'
const HALF = 'tw:w-[min(480px,calc(100vw-3rem))] tw:md:w-[min(480px,calc(50vw-5rem))]'

/** Rows as [title, what the row says under it]. */
const DOWNLOADS = [
  ['Slides from the talk', 'arxiv.org · Failed'],
  ['Reading list for the seminar', 'Web page · Failed'],
  ['Quarterly letter, Q3', 'Web page · Failed'],
  ['Attention is all you need', 'arxiv.org · On your reMarkable']
]
const DOCUMENTS = [
  ['Attention Is All You Need', '/YoLeo · 15 pages'],
  ['Slides from the talk', '/YoLeo · 32 pages'],
  ['Lecture notes, week 3', '/YoLeo/Courses · 8 pages'],
  ['Sourdough notes', '/YoLeo · 4 pages']
]
const CONFIGURATIONS = [
  ['arxiv.org', 'PDF · /YoLeo/Papers'],
  ['nature.com', 'PDF · /YoLeo/Papers'],
  ['medium.com', 'Web page · /YoLeo'],
  ['en.wikipedia.org', 'Web page · /YoLeo']
]
const NOTICES = [
  ['On your reMarkable: Slides from the talk', 'Today, 09:12'],
  ['Failed: Quarterly letter, Q3', 'Today, 08:40'],
  ['Nearing 50 days: Thesis draft', 'Yesterday'],
  ['On your reMarkable: Sourdough notes', 'Monday']
]

/**
 * A list area as a view draws it while a batch runs on its selected rows:
 * the real List, selecting, with the BatchStatus floating at the bottom in
 * the selection panel's place.
 *
 * @param {object} area
 * @param {string} area.width the surface's width classes
 * @param {string} area.label names the list
 * @param {string[][]} area.rows
 * @param {number} area.selected how many rows, from the top, the batch runs on
 * @param {import('../../lib/ui_framework/component/render_arguments.js').PassedRenderArguments} area.status
 * @returns {import('lit-html').TemplateResult}
 */
const listArea = ({ width, label, rows, selected, status }) => html`
  <div class="tw:relative tw:h-80 tw:overflow-hidden tw:bg-page tw:border tw:border-edge ${width}">
    ${List.render({
      aria: { label },
      selecting: true,
      slots: {
        items: rows.map(([title, facts], index) => ({
          selected: index < selected,
          values: { selectLabel: `Select ${title}` },
          slots: { default: title, descriptions: [{ slots: { default: facts } }] }
        }))
      }
    })}
    ${BatchStatus.render(status)}
  </div>`

// Dp14 and Dp15: sending three failed downloads again.
const SENDING_AGAIN = { values: { completed: 2, total: 3, title: 'Sending again 2 of 3…', percentText: '66%' } }
const SENT_AGAIN = {
  done: true,
  values: { succeeded: 2, failed: 1, total: 3, title: 'Sent again: 2 of 3', closeLabel: 'Close' },
  slots: {
    outcomes: [
      succeeded.descriptionWith({ word: '2 queued', facts: 'Slides from the talk, Reading list for the seminar' }),
      couldNot.descriptionWith({ word: '1 couldn’t', facts: 'Quarterly letter, Q3: the website refused access (403)' })
    ]
  }
}

const downloads = (width, status) => listArea({ width, label: 'Downloads', rows: DOWNLOADS, selected: 3, status })

export const Overview = {
  render: () => showcase(section({
    title: 'BatchStatus',
    description: 'What the selection panel turns into once a batch starts, in every area that runs batches. While ' +
      'it runs: a spinner, the title, the percentage and a thin bar. When it ends: the title, a bar split by outcome, ' +
      'one line per outcome and Close. It floats where the selection panel floats, in the same box.'
  }, appearances(appearance => html`
    ${group('Running', examples(example('Sending again 2 of 3 · Dp14', downloads(HALF, { id: `${appearance}-running`, ...SENDING_AGAIN }))))}
    ${group('Done', examples(example('Sent again: 2 of 3 · Dp15', downloads(HALF, { id: `${appearance}-done`, ...SENT_AGAIN }))))}`)))
}

export const Playground = playground(BatchStatus, {
  args: {
    title: 'Sending again 2 of 3…',
    completed: 2,
    total: 3,
    percentText: '66%',
    succeeded: 2,
    failed: 1,
    closeLabel: 'Close',
    slots: SENT_AGAIN.slots
  },
  // the layer is absolute: it needs a list area to sit at the bottom of
  frame: component => html`<div class="tw:relative tw:h-60 tw:bg-page tw:border tw:border-edge ${POPUP}">${component}</div>`
})

export const Running = {
  render: () => showcase(section({
    title: 'Running',
    description: 'The bar fills as the items are done; the title counts the item in hand and the percentage says ' +
      'how far the batch has gone. Screen readers hear the bar, not the percentage text.'
  }, examples(
    example('The start · 0 of 3', downloads(POPUP, {
      id: 'running-start', values: { completed: 0, total: 3, title: 'Sending again 1 of 3…', percentText: '0%' }
    })),
    example('The middle · 2 of 3, as on Dp14', downloads(POPUP, { id: 'running-middle', ...SENDING_AGAIN })),
    example('Almost done · 11 of 12', downloads(POPUP, {
      id: 'running-almost', values: { completed: 11, total: 12, title: 'Sending again 12 of 12…', percentText: '92%' }
    })))))
}

export const Done = {
  render: () => showcase(section({
    title: 'Done',
    description: 'The bar is split by outcome, success then danger, in proportion; an outcome no item had draws no ' +
      'segment. Each outcome gets a line in words, so the colours are never the only cue. Close puts the selection ' +
      'panel back.'
  }, examples(
    example('All succeeded · 3 of 3', downloads(POPUP, {
      id: 'done-all',
      done: true,
      values: { succeeded: 3, failed: 0, total: 3, title: 'Sent again: 3 of 3', closeLabel: 'Close' },
      slots: { outcomes: [succeeded.descriptionWith({ word: '3 queued', facts: 'Slides from the talk, Reading list for the seminar, Quarterly letter, Q3' })] }
    })),
    example('Partly failed · 2 of 3, as on Dp15', downloads(POPUP, { id: 'done-partly', ...SENT_AGAIN })),
    example('All failed · 0 of 3', downloads(POPUP, {
      id: 'done-none',
      done: true,
      values: { succeeded: 0, failed: 3, total: 3, title: 'Sent again: 0 of 3', closeLabel: 'Close' },
      slots: { outcomes: [couldNot.descriptionWith({ word: '3 couldn’t', facts: 'Not connected to your reMarkable account' })] }
    })))))
}

export const Areas = {
  render: () => showcase(
    section({
      title: 'Downloads · send again',
      description: 'Three failed downloads sent again from the popup, as on Dp14 and Dp15.'
    }, examples(
      example('Running · popup, 480px', downloads(POPUP, { id: 'downloads-running', ...SENDING_AGAIN })),
      example('Done · popup, 480px', downloads(POPUP, { id: 'downloads-done', ...SENT_AGAIN })))),
    section({
      title: 'Documents · move',
      description: 'Three documents moved to /Papers: running in the Manager\'s 480px list column (Om19), done in ' +
        'the side panel (Os20), where one of them had gone from the reMarkable.'
    }, examples(
      example('Running · Manager list column, 480px', listArea({
        width: MANAGER,
        label: 'Documents',
        rows: DOCUMENTS,
        selected: 3,
        status: { id: 'documents-running', values: { completed: 1, total: 3, title: 'Moving 2 of 3…', percentText: '33%' } }
      })),
      example('Done · side panel, 400px', listArea({
        width: SIDE_PANEL,
        label: 'Documents',
        rows: DOCUMENTS,
        selected: 3,
        status: {
          id: 'documents-done',
          done: true,
          values: { succeeded: 2, failed: 1, total: 3, title: 'Moved: 2 of 3', closeLabel: 'Close' },
          slots: {
            outcomes: [
              succeeded.descriptionWith({ word: '2 moved', facts: 'to /Papers: Attention Is All You Need, Slides from the talk' }),
              couldNot.descriptionWith({ word: '1 couldn’t', facts: 'Lecture notes, week 3: it’s gone from your reMarkable' })
            ]
          }
        }
      })))),
    section({
      title: 'Configurations · change a folder',
      description: 'Two sites\' folder changed in the Manager: the result shows here instead of the Toast of Cp20.'
    }, examples(
      example('Done · Manager list column, 480px', listArea({
        width: MANAGER,
        label: 'Configurations',
        rows: CONFIGURATIONS,
        selected: 2,
        status: {
          id: 'configurations-done',
          done: true,
          values: { succeeded: 2, failed: 0, total: 2, title: 'Folder changed: 2 of 2', closeLabel: 'Close' },
          slots: { outcomes: [succeeded.descriptionWith({ word: '2 changed', facts: 'to /YoLeo/Reading: arxiv.org, nature.com' })] }
        }
      })))),
    section({
      title: 'Notices · remove',
      description: 'Three notices removed in the side panel: until now Nm12 showed no result.'
    }, examples(
      example('Running · side panel, 400px', listArea({
        width: SIDE_PANEL,
        label: 'Notices',
        rows: NOTICES,
        selected: 3,
        status: { id: 'notices-running', values: { completed: 2, total: 3, title: 'Removing 3 of 3…', percentText: '66%' } }
      })),
      example('Done · side panel, 400px', listArea({
        width: SIDE_PANEL,
        label: 'Notices',
        rows: NOTICES,
        selected: 3,
        status: {
          id: 'notices-done',
          done: true,
          values: { succeeded: 3, failed: 0, total: 3, title: 'Removed: 3 of 3', closeLabel: 'Close' },
          slots: { outcomes: [succeeded.descriptionWith({ word: '3 removed', facts: 'from the list' })] }
        }
      })))))
}
