import { html } from 'lit-html'
import { appearances, column, example, section, showcase } from '../../../.storybook/showcase.js'
import List from '../common/list_controller.js'
import DownloadRow from './download_row.js'

// No Playground: DownloadRow is not a component, only the options it gives a ListItem.
export default { title: 'Downloads/DownloadRow', parameters: { layout: 'fullscreen' } }

/**
 * One of the Downloads view's methods. The view is not on main yet (it comes after #281's mock context), so nothing
 * runs them here: the rows' buttons only show what they would run.
 *
 * @param {string} method
 * @returns {import('../../lib/ui_framework/component/render_arguments.js').BoundMethod} what the view's
 *   `boundMethodToChildComponent(method)` gives
 */
const press = method => ({ identifier: 'yo-downloads--downloads', method })

/** Each inline action's words, as the view passes them. */
const ACTION_LABELS = {
  pause: 'Pause',
  cancel: 'Cancel',
  resume: 'Resume',
  tryAgain: 'Try again',
  sendAgain: 'Send again',
  openInDocuments: 'Open in Documents'
}

/** The inline actions the view passes for each state. */
const STATE_ACTIONS = {
  reading: ['pause', 'cancel'],
  sending: [],
  queued: ['cancel'],
  paused: ['resume', 'cancel'],
  cancelled: ['sendAgain'],
  interrupted: ['resume', 'cancel'],
  failed: ['tryAgain'],
  onYourRemarkable: ['openInDocuments']
}

const icon = name => ({ values: { name } })

/** Dp04's row menu, for a download on the reMarkable. */
const MENU = {
  label: 'More actions',
  groups: [
    {
      slots: {
        items: [
          { slots: { default: 'Open in Documents', leadingVisual: icon('file') } },
          { slots: { default: 'Details and log', leadingVisual: icon('list') } },
          { slots: { default: 'Open the link', leadingVisual: icon('external') } }
        ]
      }
    },
    {
      slots: {
        items: [
          { slots: { default: 'Send again', leadingVisual: icon('retry') } },
          { variant: 'danger', slots: { default: 'Remove from the list', leadingVisual: icon('trash') } }
        ]
      }
    }
  ]
}

/**
 * A download as the boards draw it, in the words a view would pass.
 *
 * @typedef {object} Download
 * @property {string} key keeps the rows' ids apart
 * @property {string} state
 * @property {string} title
 * @property {string} link
 * @property {string} word
 * @property {string} facts
 * @property {number} [progress]
 * @property {string} [reason]
 */

/** @type {Record<string, Download>} */
const DOWNLOADS = {
  reading: { key: 'attention', state: 'reading', title: 'Attention Is All You Need', link: 'arxiv.org/pdf/1706.03762', word: 'Reading', facts: 'PDF · 2.2 MB · /YoLeo', progress: 30 },
  sending: { key: 'annual', state: 'sending', title: 'Annual report 2025', link: 'example.com/investors/annual-report-2025.pdf', word: 'Sending', facts: '3.1 of 4.8 MB · /YoLeo', progress: 64 },
  queued: { key: 'slides', state: 'queued', title: 'Slides from the talk', link: 'talks.example.org/e-ink/slides.pdf', word: 'Queued', facts: 'PDF · 2.2 MB · /YoLeo' },
  paused: { key: 'programme', state: 'paused', title: 'Conference programme', link: 'conference.example.org/programme.pdf', word: 'Paused', facts: 'PDF · 3.1 of 4.8 MB · /YoLeo', progress: 64 },
  cancelled: { key: 'notes', state: 'cancelled', title: 'Field notes from the archive', link: 'archive.example.org/field-notes.epub', word: 'Cancelled', facts: 'EPUB · 1.2 MB · 10:12' },
  interrupted: { key: 'lecture', state: 'interrupted', title: 'Lecture notes, week 12', link: 'course.example.edu/week-12.pdf', word: 'Interrupted', facts: 'Trying again at 10:52', progress: 45 },
  failed: { key: 'letter', state: 'failed', title: 'Quarterly letter, Q3', link: 'letters.example.org/2026/q3/quarterly-letter.pdf', word: 'Failed', facts: 'PDF · /YoLeo · 10:48', reason: 'The website refused access (403).' },
  onYourRemarkable: { key: 'seminar', state: 'onYourRemarkable', title: 'Reading list for the seminar', link: 'seminar.example.edu/reading-list.pdf', word: 'On your reMarkable', facts: 'PDF · 12 pages · 2 h ago' }
}

/** Dp01's list: a download under way, one waiting, one failed and one on the reMarkable. */
const DP01 = [DOWNLOADS.reading, DOWNLOADS.sending, DOWNLOADS.queued, DOWNLOADS.failed, DOWNLOADS.onYourRemarkable]

/** Dp23's long texts: a title over two lines, a long link, long facts and a reason that wraps. */
const LONG = [
  {
    key: 'long-sending',
    state: 'sending',
    title: 'Proceedings of the twelfth international conference on the typography of electronic paper, with the ' +
      'workshop papers, the posters and the panel transcripts',
    link: 'conferences.example.org/2026/proceedings/volume-12/full-proceedings-with-workshops-and-posters.pdf',
    word: 'Sending',
    facts: '41.6 of 96.2 MB · /YoLeo/Conferences/Typography of electronic paper/2026',
    progress: 43
  },
  {
    key: 'long-failed',
    state: 'failed',
    title: 'Ein sehr langer Dateiname ohne Leerzeichen: Jahresabschlussberichtszusammenfassungsentwurf2026',
    link: 'documents.example.de/berichte/2026/jahresabschlussberichtszusammenfassungsentwurf2026.pdf',
    word: 'Failed',
    facts: 'PDF · /YoLeo/Berichte/Jahresabschluss · 10:48',
    reason: 'The website asked for a sign-in, so the page could not be read. Open the link, sign in, and try again ' +
      'while the page is still open in this browser.'
  }
]

/**
 * A download's row options, with what the view passes and the options on top.
 *
 * @param {string} prefix keeps ids apart when a story shows a list twice
 * @param {Download} download
 * @param {object} [options] selected, current
 * @returns {object} ListItem options
 */
const rowOf = (prefix, { key, state, title, link, word, facts, progress, reason }, options = {}) => DownloadRow.forDownload(state).itemWith({
  id: `${prefix}-${key}`,
  title,
  link,
  word,
  facts,
  ...(progress !== undefined && { progress, progressText: `${progress}%` }),
  ...(reason !== undefined && { reason }),
  selectLabel: `Select ${title}`,
  actions: Object.fromEntries(STATE_ACTIONS[state].map(name => [name, { label: ACTION_LABELS[name], press: press(name) }])),
  menu: MENU,
  select: press('toggleSelection'),
  open: press('showDetails'),
  ...options
})

/**
 * Rows in a List, as they always sit, at a width; never wider than the canvas. A Downloads list is always `selecting`,
 * so every row shows its checkbox. Width classes are passed written out in full, so Tailwind generates them.
 *
 * @param {object[]} items ListItem options
 * @param {object} [options]
 * @param {string} [options.width] a `tw:w-[…]` class
 * @returns {import('lit-html').TemplateResult}
 */
const list = (items, { width = 'tw:w-[440px]' } = {}) => html`
  <div class="${width} tw:max-w-[calc(100vw-6rem)] tw:border-t tw:border-line">
    ${List.render({ aria: { label: 'Downloads' }, selecting: true, slots: { items } })}
  </div>`

export const Overview = {
  render: () => showcase(section({
    title: 'DownloadRow',
    description: 'One download as a row of the Downloads list (Dp01): the title, the link line, the state line, a ' +
      'bar or a reason, the state\'s inline actions and More. Not a component: it gives a ListItem its options.'
  }, appearances(appearance => list(DP01.map(download => rowOf(`overview-${appearance}`, download))))))
}

export const States = {
  render: () => showcase(section({
    title: 'States',
    description: 'DownloadRow.forDownload(state), one row per state: raised while under way, with a bar (paused ' +
      'when paused, as in Ds16) or the reason a download failed, and the state\'s inline actions.'
  }, appearances(appearance => column(...Object.values(DOWNLOADS).map(download =>
    example(download.state, list([rowOf(`states-${appearance}`, download)])))))))
}

export const Selecting = {
  render: () => showcase(section({
    title: 'Selecting',
    description: 'Two rows selected, on the sunk fill (Dp11). A Downloads list always shows every row\'s checkbox, ' +
      'not only on hover.'
  }, appearances(appearance => list(DP01.map(download => rowOf(`selecting-${appearance}`, download, {
    selected: [DOWNLOADS.queued, DOWNLOADS.failed].includes(download)
  }))))))
}

export const Current = {
  render: () => showcase(section({
    title: 'Current',
    description: 'The open row in the Manager (Dm01): the failed download whose details show beside the list, on ' +
      'the sunk fill with the ink bar.'
  }, appearances(appearance => list(DP01.map(download => rowOf(`current-${appearance}`, download, {
    current: download === DOWNLOADS.failed
  })), { width: 'tw:w-[480px]' }))))
}

export const LongTexts = {
  name: 'Long texts',
  render: () => showcase(section({
    title: 'Long texts',
    description: 'Dp23: the title cuts after two lines and shows in full in its tooltip, the link and state lines ' +
      'cut at the end, and the reason wraps.'
  }, list(LONG.map(download => rowOf('long', download)), { width: 'tw:w-[424px]' })))
}

export const Surfaces = {
  render: () => showcase(section({
    title: 'Surfaces',
    description: 'The same list in the popup, the side panel (Ds01) and the Manager\'s list column: only the width ' +
      'changes.'
  }, column(
    example('Popup · 424px', list(DP01.map(download => rowOf('popup', download)), { width: 'tw:w-[424px]' })),
    example('Side panel · 400px', list(DP01.map(download => rowOf('side-panel', download)), { width: 'tw:w-[400px]' })),
    example('Manager list column · 480px', list(DP01.map(download => rowOf('manager', download)), { width: 'tw:w-[480px]' }))
  )))
}
