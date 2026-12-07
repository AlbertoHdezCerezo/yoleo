import { html, nothing } from 'lit-html'
import Log from '../common/log_controller.js'
import ProgressBar from '../common/progress_bar_controller.js'
import Text from '../common/text_controller.js'

/**
 * The design A′ boards ("Every status") for the Downloads stories: every
 * attempt drawn on them, in the words a view would pass. DownloadAttempt's
 * stories render one card each; DownloadDetail's put them in a pane.
 */

export const STAGES = [
  { name: 'Read the page', icon: 'globe' },
  { name: 'Download the file', icon: 'download' },
  { name: 'Check the document', icon: 'file' },
  { name: 'Send to your reMarkable', icon: 'tablet' }
]

/** How a step's state reads on its description line: its tone, icon and word. */
export const STEP_STATES = {
  done: { tone: 'success', icon: 'check', word: 'Done' },
  running: { tone: 'ink', icon: 'pulse' },
  paused: { tone: 'muted', icon: 'pause', word: 'Paused' },
  interrupted: { tone: 'attention', icon: 'alert', word: 'Interrupted' },
  cancelled: { tone: 'muted', icon: 'square', word: 'Cancelled' },
  failed: { tone: 'danger', icon: 'no-access', word: 'Failed' }
}

/** The not-reached row's title, for the stages left after the last one reached. */
const NOT_REACHED_TITLES = { 1: 'Send to your reMarkable', 2: 'Check the document, send it', 3: 'Download, check and send' }

const line = (time, message, tone = 'plain') => ({ tone, values: { datetime: `2026-12-06T${time}` }, slots: { time, default: message } })

const D50 = 'Default · PDF and EPUB, up to 50 MB'
export const D100 = 'Default · PDF and EPUB, up to 100 MB'

/**
 * One step reached: the stage's icon and name, its state line and, in its
 * extra, its thin bar (while it has one) over its log.
 *
 * @param {number} stage the stage's position
 * @param {{ state: string, word?: string, detail: string, progress?: number, lines: object[] }} step
 * @returns {object} ListItem options
 */
const step = (stage, { state, word, detail, progress, lines }) => {
  const { tone, icon, word: stateWord } = STEP_STATES[state]
  const bar = progress === undefined
    ? nothing
    : ProgressBar.render({ size: 'small', paused: state === 'paused', values: { value: progress, label: STAGES[stage].name } })
  return {
    slots: {
      default: STAGES[stage].name,
      leadingVisual: { values: { name: STAGES[stage].icon } },
      descriptions: [{ tone, slots: { icon: { values: { name: icon } }, state: word ?? stateWord, default: detail } }],
      extra: html`<div class="tw:flex tw:flex-col tw:gap-2.5">${bar}${Log.render({ slots: { lines } })}</div>`
    }
  }
}

/**
 * The one muted row for the stages after the last one reached.
 *
 * @param {number} reached how many stages were reached
 * @param {boolean} going whether the attempt is still going, which adds "yet"
 * @returns {object | undefined} ListItem options, or nothing when every stage was reached
 */
const notReached = (reached, going) => {
  const left = STAGES.length - reached
  if (left === 0) return undefined
  const words = `${left === 1 ? 'Not reached' : `${left} steps not reached`}${going ? ' yet' : ''}`
  return {
    slots: {
      default: NOT_REACHED_TITLES[left],
      leadingVisual: { values: { name: STAGES[reached].icon } },
      descriptions: [{ slots: { icon: { values: { name: 'square' } }, default: words } }]
    }
  }
}

const READ_DONE = (time) => step(0, {
  state: 'done',
  detail: `${time} · 2 s · 1 PDF link found`,
  lines: [line(time, 'Asked letters.example.org for the page.'), line(time, 'Found one PDF link: quarterly-letter.pdf.', 'success')]
})
const DOWNLOAD_DONE = (time, took) => step(1, {
  state: 'done',
  detail: `${time} · ${took} · 62.4 MB`,
  lines: [line(time, 'Started downloading quarterly-letter.pdf, 62.4 MB.'), line(time, 'Downloaded 62.4 MB.', 'success')]
})
const CHECK_DONE = (time) => step(2, {
  state: 'done',
  detail: `${time} · 1 s · PDF, 48 pages`,
  lines: [line(time, 'Looked inside the file: a PDF, 48 pages.'), line(time, 'Within Default’s limit, 100 MB.', 'success')]
})

/**
 * DownloadAttempt options from a board's attempt.
 *
 * @param {object} attempt
 * @param {string} [prefix] for an id made of it and the attempt's number, which DownloadDetail keys its cards by;
 *   with none, the card gets one of its own
 * @returns {object} DownloadAttempt options
 */
export const attemptOptions = ({ number, state, word, open = true, going = false, time, progress, details, summary, steps }, prefix) => ({
  ...(prefix && { id: `${prefix}-attempt-${number}` }),
  values: {
    state,
    open,
    showLabel: 'Show steps',
    hideLabel: 'Hide steps',
    progressText: progress?.[1] ?? ''
  },
  slots: {
    heading: `Attempt ${number}`,
    state: word,
    time,
    ...(progress && { progress: { values: { value: progress[0], label: `Attempt ${number}` } } }),
    details: {
      slots: {
        items: details.map(([term, value, tone]) => ({ slots: { term, default: tone ? Text.render({ tone, slots: { default: value } }) : value } }))
      }
    },
    summary,
    steps,
    notReached: notReached(steps.length, going)
  }
})

export const RUNNING_FIRST = {
  number: 1,
  state: 'reading',
  word: 'Downloading',
  going: true,
  time: 'Today, 11:41 · 9 s so far',
  progress: [38, '38% · step 2 of 4'],
  details: [['Started by', 'You, from the toolbar'], ['Configuration', D100], ['Folder', '/YoLeo']],
  summary: '1 done, on step 2 of 4',
  steps: [READ_DONE('11:41:02'), step(1, {
    state: 'running',
    word: 'Downloading',
    detail: 'since 11:41:03 · 23.7 of 62.4 MB',
    progress: 38,
    lines: [line('11:41:03', 'Found the file: quarterly-letter.pdf, 62.4 MB.'), line('11:41:03', 'Started downloading it.'), line('11:41:11', '23.7 of 62.4 MB downloaded…', 'muted')]
  })]
}

export const RUNNING_AGAIN = {
  number: 3,
  state: 'sending',
  word: 'Sending',
  going: true,
  time: 'Today, 11:02 · 12 s so far',
  progress: [91, '91% · step 4 of 4'],
  details: [['Started by', 'You, with Try again'], ['Configuration', D100], ['Folder', '/YoLeo']],
  summary: '3 done, on step 4 of 4',
  steps: [READ_DONE('11:02:07'), DOWNLOAD_DONE('11:02:13', '6 s'), CHECK_DONE('11:02:14'), step(3, {
    state: 'running',
    word: 'Sending',
    detail: 'since 11:02:15 · 40.0 of 62.4 MB',
    progress: 64,
    lines: [
      line('11:02:15', 'Found /YoLeo on your reMarkable.'),
      line('11:02:16', 'Started sending “Quarterly letter, Q3”.'),
      line('11:02:18', '40.0 of 62.4 MB sent…', 'muted'),
      line('11:02:18', 'It can’t be paused or cancelled now: sending finishes on its own.', 'muted')
    ]
  })]
}

export const PAUSED = {
  number: 1,
  state: 'paused',
  word: 'Paused',
  going: true,
  time: 'Today, 11:41 · 14 s before the pause',
  progress: [45, '45% · step 2 of 4'],
  details: [['Started by', 'You, from the toolbar'], ['Configuration', D100], ['Folder', '/YoLeo'], ['Paused at', 'Download the file: 28.1 of 62.4 MB']],
  summary: '1 done, paused on step 2 of 4',
  steps: [READ_DONE('11:41:02'), step(1, {
    state: 'paused',
    detail: 'at 11:41:16 · 28.1 of 62.4 MB',
    progress: 45,
    lines: [
      line('11:41:03', 'Started downloading quarterly-letter.pdf, 62.4 MB.'),
      line('11:41:16', 'You paused it at 28.1 MB.'),
      line('11:41:16', 'Resume to carry on from here while the browser stays open; after a restart it starts again.', 'muted')
    ]
  })]
}

export const INTERRUPTED = {
  number: 1,
  state: 'interrupted',
  word: 'Interrupted',
  going: true,
  time: 'Today, 09:12 · 20 s',
  details: [['Started by', 'You, from the toolbar'], ['Configuration', D100], ['Folder', '/YoLeo'], ['Stopped at', 'Download the file: the browser closed', 'attention']],
  summary: '1 done, stopped on step 2 of 4',
  steps: [READ_DONE('09:12:02'), step(1, {
    state: 'interrupted',
    detail: '09:12:22 · 31.0 of 62.4 MB',
    lines: [
      line('09:12:03', 'Started downloading quarterly-letter.pdf, 62.4 MB.'),
      line('09:12:22', 'The browser closed at 31.0 MB.'),
      line('09:12:22', 'Files aren’t kept, so resuming starts it again from the beginning.', 'attention')
    ]
  })]
}

export const CANCELLED = {
  number: 1,
  state: 'cancelled',
  word: 'Cancelled',
  time: 'Today, 11:41 · 7 s',
  details: [['Started by', 'You, from the toolbar'], ['Configuration', D100], ['Folder', '/YoLeo'], ['Cancelled at', 'Download the file: 12.5 of 62.4 MB']],
  summary: '1 done, cancelled on step 2 of 4',
  steps: [READ_DONE('11:41:02'), step(1, {
    state: 'cancelled',
    detail: 'at 11:41:09 · 12.5 of 62.4 MB',
    lines: [
      line('11:41:03', 'Started downloading quarterly-letter.pdf, 62.4 MB.'),
      line('11:41:09', 'You cancelled it at 12.5 MB.'),
      line('11:41:09', 'Nothing reached your reMarkable. You can download it again.', 'muted')
    ]
  })]
}

export const failedTooLarge = (open) => ({
  number: 2,
  state: 'failed',
  word: 'Failed',
  open,
  time: 'Today, 10:48 · 21 s',
  details: [['Started by', 'You, with Try again'], ['Configuration', D50], ['Folder', '/YoLeo'], ['Stopped at', 'Check the document: the file is too large', 'danger']],
  summary: '2 done, stopped at step 3 of 4',
  steps: [READ_DONE('10:48:12'), DOWNLOAD_DONE('10:48:30', '18 s'), step(2, {
    state: 'failed',
    detail: '10:48:31 · 1 s',
    lines: [
      line('10:48:30', 'Looked inside the file: a PDF, 48 pages.'),
      line('10:48:31', 'Compared its size, 62.4 MB, with Default’s limit, 50 MB.'),
      line('10:48:31', 'Too large for this configuration. Raise the limit, or pick a smaller file.', 'danger')
    ]
  })]
})

export const failedSignIn = (open) => ({
  number: 1,
  state: 'failed',
  word: 'Failed',
  open,
  time: 'Today, 10:31 · 4 s',
  details: [['Started by', 'You, from the toolbar'], ['Configuration', D50], ['Folder', '/YoLeo'], ['Stopped at', 'Read the page: the site asks for a sign-in', 'danger']],
  summary: 'Stopped at step 1 of 4',
  steps: [step(0, {
    state: 'failed',
    detail: '10:31:04 · 4 s',
    lines: [
      line('10:31:00', 'Asked letters.example.org for the page.'),
      line('10:31:04', 'The site answered 403: it wants a sign-in first.'),
      line('10:31:04', 'Sign in to letters.example.org in this browser, then try again.', 'danger')
    ]
  })]
})

export const FAILED_AFTER_RETRIES = {
  number: 1,
  state: 'failed',
  word: 'Failed',
  time: 'Today, 11:41 · 1 min 12 s',
  details: [['Started by', 'You, from the toolbar'], ['Configuration', D100], ['Folder', '/YoLeo'], ['Stopped at', 'Send to your reMarkable: the cloud can’t be reached', 'danger']],
  summary: '3 done, stopped at step 4 of 4',
  steps: [READ_DONE('11:41:02'), DOWNLOAD_DONE('11:41:08', '6 s'), CHECK_DONE('11:41:09'), step(3, {
    state: 'failed',
    detail: '11:42:14 · 1 min 5 s · tried 3 more times',
    lines: [
      line('11:41:09', 'Started sending “Quarterly letter, Q3”.'),
      line('11:41:12', 'The connection dropped. Trying again (1 of 3)…', 'muted'),
      line('11:41:27', 'Still no answer. Trying again (2 of 3)…', 'muted'),
      line('11:41:57', 'Still no answer. Trying again (3 of 3)…', 'muted'),
      line('11:42:14', 'The reMarkable cloud can’t be reached. Check your connection, then try again.', 'danger')
    ]
  })]
}

export const SENT = {
  number: 1,
  state: 'onYourRemarkable',
  word: 'On your reMarkable',
  time: 'Today, 11:02 · 14 s',
  details: [['Started by', 'You, from the toolbar'], ['Configuration', D100], ['Folder', '/YoLeo'], ['Saved as', '/YoLeo/Quarterly letter, Q3 · PDF, 48 pages, 62.4 MB']],
  summary: 'All 4 steps done',
  steps: [READ_DONE('11:02:07'), DOWNLOAD_DONE('11:02:13', '6 s'), CHECK_DONE('11:02:14'), step(3, {
    state: 'done',
    detail: '11:02:19 · 4 s',
    lines: [
      line('11:02:15', 'Found /YoLeo on your reMarkable.'),
      line('11:02:16', 'Started sending “Quarterly letter, Q3”.'),
      line('11:02:19', 'The reMarkable cloud has it; it syncs to the tablet next time it is online.', 'success')
    ]
  })]
}

export const siteDown = (number, time, open) => ({
  number,
  state: 'failed',
  word: 'Failed',
  open,
  time: `Today, ${time} · 31 s`,
  details: [['Started by', 'You, with Try again'], ['Configuration', D100], ['Folder', '/YoLeo/Reports'], ['Stopped at', 'Read the page: the site didn’t answer', 'danger']],
  summary: 'Stopped at step 1 of 4',
  steps: [step(0, {
    state: 'failed',
    detail: `${time}:31 · 31 s`,
    lines: [
      line(`${time}:00`, 'Asked example-corp.com for the page.'),
      line(`${time}:31`, 'No answer after 30 seconds.'),
      line(`${time}:31`, 'The site didn’t answer. It may be down: try again later, or open the link to check it.', 'danger')
    ]
  })]
})
