import { html } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { ListController } from './list_controller.js'
import { LogController } from './log_controller.js'
import { LogLineController } from './log_line_controller.js'

export default { title: 'Common/Log', parameters: { layout: 'fullscreen' } }

/** One LogLine's options: the time shown, the message and its tone. */
const line = (time, message, tone = 'plain') => ({ tone, values: { datetime: `2026-12-06T${time}` }, slots: { time, default: message } })

// The design A′ boards' log boxes.
const FAILED = [
  line('10:48:30', 'Looked inside the file: a PDF, 48 pages.'),
  line('10:48:31', 'Compared its size, 62.4 MB, with Default’s limit, 50 MB.'),
  line('10:48:31', 'Too large for this configuration. Raise the limit, or pick a smaller file.', 'danger')
]

const SENDING = [
  line('11:02:15', 'Found /YoLeo on your reMarkable.'),
  line('11:02:16', 'Started sending “Quarterly letter, Q3”.'),
  line('11:02:18', '40.0 of 62.4 MB sent…', 'muted'),
  line('11:02:18', 'It can’t be paused or cancelled now: sending finishes on its own.', 'muted')
]

const INTERRUPTED = [
  line('09:12:03', 'Started downloading quarterly-letter.pdf, 62.4 MB.'),
  line('09:12:22', 'The browser closed at 31.0 MB.'),
  line('09:12:22', 'Files aren’t kept, so resuming starts it again from the beginning.', 'attention')
]

const RETRIES = [
  line('11:41:09', 'Started sending “Quarterly letter, Q3”.'),
  line('11:41:12', 'The connection dropped. Trying again (1 of 3)…', 'muted'),
  line('11:41:27', 'Still no answer. Trying again (2 of 3)…', 'muted'),
  line('11:41:57', 'Still no answer. Trying again (3 of 3)…', 'muted'),
  line('11:42:14', 'The reMarkable cloud can’t be reached. Check your connection, then try again.', 'danger')
]

const SENT = [
  line('11:02:15', 'Found /YoLeo on your reMarkable.'),
  line('11:02:16', 'Started sending “Quarterly letter, Q3”.'),
  line('11:02:19', 'The reMarkable cloud has it; it syncs to the tablet next time it is online.', 'success')
]

const TONES = [
  ['Plain · what happened', line('10:48:30', 'Looked inside the file: a PDF, 48 pages.')],
  ['Muted · work still going', line('11:02:18', '40.0 of 62.4 MB sent…', 'muted')],
  ['Success · the step\'s good end', line('11:02:19', 'The reMarkable cloud has it.', 'success')],
  ['Attention · a warning, with the alert icon', line('09:12:22', 'Files aren’t kept, so resuming starts it again from the beginning.', 'attention')],
  ['Danger · why it stopped, with the alert icon', line('10:48:31', 'Too large for this configuration. Raise the limit, or pick a smaller file.', 'danger')]
]

/**
 * A log as wide as a step's column in the Manager's detail pane, never wider
 * than a narrow canvas or, from md, than half of it (a light or dark panel).
 * Width classes are written out in full, so Tailwind generates them.
 *
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const box = (content) => html`<div class="tw:w-[420px] tw:max-w-[calc(100vw-6rem)] tw:md:max-w-[calc(50vw-5rem)]">${content}</div>`

const log = (lines) => LogController.render({ slots: { lines } })

const overview = () => html`
  ${group('Failed', examples(example('Danger · the reason it stopped', box(log(FAILED)))))}
  ${group('Running', examples(example('Muted · live lines', box(log(SENDING)))))}
  ${group('Interrupted', examples(example('Attention · a warning', box(log(INTERRUPTED)))))}
  ${group('Sent', examples(example('Success · the last line', box(log(SENT)))))}`

export const Overview = {
  render: () => showcase(section({
    title: 'Log',
    description: 'A download attempt\'s timed log: an ordered list in a sunk box, each line a tabular time and a message ' +
      'in its tone. It is not a live region, so new lines are not announced.'
  }, appearances(overview)))
}

// Log itself has no variants or values: the playground tries a LogLine, shown last in a Log after two plain lines.
export const Playground = playground(LogLineController, {
  args: { tone: 'danger', datetime: '2026-12-06T10:48:31', slots: FAILED[2].slots },
  frame: (_, { tone, datetime, slots }) => box(log([...FAILED.slice(0, 2), { tone, values: { datetime }, slots }]))
})

export const Tones = {
  render: () => showcase(section({
    title: 'Tones',
    description: 'The tone colours the message; the time stays muted. Attention and danger are semibold and lead with the ' +
      'alert icon, and their words say what is wrong, so the tone never rests on colour alone.'
  }, appearances(() => column(...TONES.map(([label, options]) => example(label, box(log([options]))))))))
}

export const LongLog = {
  name: 'Long log',
  render: () => showcase(section({
    title: 'Retries and long messages',
    description: 'Automatic retries are muted lines, and a long message wraps beside its time, which keeps its 60px column.'
  }, examples(
    example('Three retries, then the reason', box(log(RETRIES))),
    example('A narrow column · 280px', html`<div class="tw:w-[280px] tw:max-w-[calc(100vw-6rem)]">${log(RETRIES)}</div>`))))
}

// The step accordion as DownloadAttempt will draw it: an expandable ListItem whose extra slot holds the log.
const step = (id, title, state, tone, lines) => ({
  id,
  values: { interactive: true, expandable: true, expanded: true },
  slots: {
    default: title,
    leadingVisual: { values: { name: 'download' } },
    trailingVisual: { values: { name: 'chevron-up' } },
    descriptions: [{ tone, slots: { state, default: '09:12:03 · 19 s · 31.0 of 62.4 MB' } }],
    extra: log(lines)
  }
})

export const InAStep = {
  name: 'In a step',
  render: () => showcase(section({
    title: 'In a step',
    description: 'A step of a download attempt, opened: an expandable ListItem with the log in its extra slot, as ' +
      'DownloadAttempt places it.'
  }, appearances(appearance => box(html`
    <div class="tw:border-t tw:border-line">
      ${ListController.render({
        aria: { label: `Steps · ${appearance}` },
        slots: { items: [step(`step-${appearance}`, 'Download the file', 'Interrupted', 'attention', INTERRUPTED)] }
      })}
    </div>`))))
}
