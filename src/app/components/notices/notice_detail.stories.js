import { html } from 'lit-html'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, examples, section, showcase } from '../../../../.storybook/showcase.js'
import { TimelineComponent } from '../../../lib/ui_framework/components/timeline_component.js'
import { SectionHeaderComponent } from '../layout/section_header_component.js'
import { ListDetailLayoutComponent } from '../layout/list_detail_layout_component.js'
import { SidePanelPinnedAreaComponent } from '../layout/side_panel_pinned_area_component.js'
import { NoticeDetailComponent } from './notice_detail_component.js'
import NoticeEntry from './notice_entry.js'

export default { title: 'Notices/NoticeDetail', parameters: { layout: 'fullscreen' } }

// The boards' panes (Nm01, Ns01, Nm14, Ns14, Nm13), in the words a view would pass; the boards' "Failure" is "Failed"
// (decision 1). The kinds with no board of their own have words and buttons made up in the same style.

const icon = name => ({ values: { name } })

/**
 * A Button's options: its words, its icon, if any, and whatever the board adds.
 *
 * @param {string} word
 * @param {string|null} name the icon's, or null for none
 * @param {object} [options] the Button's other options
 * @returns {object} Button options
 */
const button = (word, name, options = {}) => ({ ...options, slots: { default: word, ...(name && { leadingVisual: icon(name) }) } })

/**
 * The view's buttons for a notice: its follow-up (primary), the extra ones, then Remove.
 *
 * @param {object} follow Button options
 * @param {...object} others Button options
 * @returns {object[]} Button options
 */
const buttons = (follow, ...others) => [{ ...follow, variant: 'primary' }, ...others, button('Remove', 'trash', { variant: 'invisible' })]

const TRY_AGAIN = button('Try again', 'retry')

const NOTICES = {
  failed: {
    kind: 'failed',
    title: 'Couldn’t send “Quarterly letter, Q3”',
    word: 'Failed',
    time: 'Today, 10:48',
    message: 'The website refused access (403).',
    buttons: buttons(button('Open the download', 'list'), TRY_AGAIN),
    linkedDownload: {
      values: { state: 'failed', format: '' },
      slots: { title: 'Quarterly letter, Q3', link: 'letters.example.org/2026/q3/quarterly-letter.pdf', state: 'Failed', stateFacts: '2 attempts' }
    }
  },
  onYourRemarkable: {
    kind: 'onYourRemarkable',
    title: '“Attention is all you need” is on your reMarkable',
    word: 'On your reMarkable',
    time: 'Today, 10:41',
    message: 'It is in /YoLeo/Papers to read.',
    buttons: buttons(button('Open in Documents', 'file'))
  },
  downloadsWaiting: {
    kind: 'downloadsWaiting',
    title: '2 downloads are waiting',
    word: 'Downloads waiting',
    time: 'Today, 10:30',
    message: 'They stopped when YoLeo was closed. Resume them to send them to your reMarkable.',
    buttons: buttons(button('Resume both', 'play'))
  },
  connection: {
    kind: 'connection',
    title: 'The reMarkable cloud couldn’t be reached',
    word: 'Connection',
    time: 'Yesterday, 18:30',
    message: 'Downloads were read and waited until the connection was back, 12 minutes later.',
    buttons: buttons(button('Check the connection', 'cloud-off'))
  },
  nearing50Days: {
    kind: 'nearing50Days',
    title: '“Annual report 2024” is nearing 50 days',
    word: 'Nearing 50 days',
    time: 'Yesterday, 18:05',
    message: 'It has not been opened for 46 days. The reMarkable cloud may remove it after 50.',
    buttons: buttons(button('Open the document', 'file'))
  },
  accessWithdrawn: {
    kind: 'accessWithdrawn',
    title: 'YoLeo can no longer reach your reMarkable',
    word: 'Access withdrawn',
    time: '2 Dec',
    message: 'This browser was removed from your reMarkable account. Pair again to send downloads.',
    buttons: buttons(button('Pair again', null))
  },
  long: {
    kind: 'failed',
    title: 'Couldn’t send “A very long title for a paper about the attention mechanism in neural networks, its variants and what they learn over many layers”',
    word: 'Failed',
    time: 'Today, 10:48',
    message: 'The website answered with a page instead of the document: it may need you to sign in, accept its cookies ' +
      'or solve a check first. Open the link in a tab, then try again from here once the document shows.',
    buttons: buttons(button('Open the download', 'list'), TRY_AGAIN),
    linkedDownload: {
      values: { state: 'failed', format: '' },
      slots: {
        title: 'A very long title for a paper about the attention mechanism in neural networks, its variants and what they learn over many layers',
        link: 'research.example.org/papers/2026/attention-mechanisms-variants-and-what-they-learn.pdf',
        state: 'Failed',
        stateFacts: '3 attempts'
      }
    }
  }
}

/**
 * NoticeDetail options from a notice.
 *
 * @param {object} notice
 * @param {string} [surface]
 * @returns {object} NoticeDetail options
 */
const detailOptions = ({ kind, title, word, time, message, buttons, linkedDownload }, surface = 'popup') => ({
  surface,
  values: { kind, ...(linkedDownload && { linkedDownloadLabel: 'The download' }) },
  slots: { title, kind: word, time, message, buttons, ...(linkedDownload && { linkedDownload }) }
})

// Each surface's room for the pane, inside its padding, never wider than a narrow canvas. Width classes are written
// out in full, so Tailwind generates them.
const MANAGER = 'tw:w-[560px] tw:max-w-[calc(100vw-6rem)]'
const SIDE_PANEL = 'tw:w-[336px] tw:max-w-[calc(100vw-6rem)]'

/**
 * A pane at a surface's width; in light and dark panels, from md, never wider than half the canvas.
 *
 * @param {string} width
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const pane = (width, content) => html`<div class="${width} tw:md:max-w-[calc(50vw-5rem)]">${content}</div>`

const managerPane = notice => pane(MANAGER, NoticeDetailComponent.render(detailOptions(notice, 'manager')))
const sidePanelPane = notice => pane(SIDE_PANEL, NoticeDetailComponent.render(detailOptions(notice, 'sidePanel')))

export const Overview = {
  render: () => showcase(section({
    title: 'NoticeDetail',
    description: 'One notice in full: its title, its kind and time, what happened, the buttons that act on it and, ' +
      'for a notice about a download, that download. The same pane on every surface; only the title changes size.'
  }, appearances(() => column(
    example('Manager · a failed download (Nm01)', managerPane(NOTICES.failed)),
    example('Side panel · the connection (Ns14)', sidePanelPane(NOTICES.connection)))))
  )
}

// The playground takes the values as arguments of their own.
const { values: PLAYGROUND_VALUES, ...PLAYGROUND_OPTIONS } = detailOptions(NOTICES.failed, 'manager')

export const Playground = playground(NoticeDetailComponent, {
  args: { ...PLAYGROUND_VALUES, ...PLAYGROUND_OPTIONS },
  frame: component => html`<div class=${MANAGER}>${component}</div>`
})

export const Kinds = {
  render: () => showcase(section({
    title: 'Kinds',
    description: 'The kind line takes its icon and tone from StateLabel, and the view passes the buttons that fit: ' +
      'the follow-up first, "Try again" for a failed download, then Remove. Only a failed notice shows its download.'
  }, appearances(() => column(
    example('Failed, with its download (Ns01)', sidePanelPane(NOTICES.failed)),
    example('On your reMarkable', sidePanelPane(NOTICES.onYourRemarkable)),
    example('Downloads waiting', sidePanelPane(NOTICES.downloadsWaiting)),
    example('Connection, without a download (Ns14)', sidePanelPane(NOTICES.connection)),
    example('Nearing 50 days', sidePanelPane(NOTICES.nearing50Days)),
    example('Access withdrawn', sidePanelPane(NOTICES.accessWithdrawn)))))
  )
}

/**
 * A notice's entry on the timeline beside the pane, drawn as the Notices section draws it.
 *
 * @param {string} kind
 * @param {string} time
 * @param {object} [state] `current`
 * @returns {object} TimelineItem options
 */
const entryOf = (kind, time, { current = false } = {}) => NoticeEntry.forNotice(kind).itemWith({
  id: `surfaces-${kind}`,
  datetime: `2026-12-10T${time}:00Z`,
  time,
  title: NOTICES[kind].title,
  sentence: NOTICES[kind].message,
  current,
  follow: { label: 'Open' },
  menu: { label: 'More actions', groups: [{ slots: { items: [{ variant: 'danger', slots: { default: 'Remove' } }] } }] }
})

/**
 * The Manager's split around the pane, with the Notices timeline on its left.
 *
 * @param {unknown} detail what NoticeDetail.render() returns
 * @returns {import('lit-html').TemplateResult}
 */
const managerSplit = detail => html`
  <div class="tw:max-w-full tw:overflow-x-auto">
    <div class="tw:flex tw:h-[520px] tw:w-[1120px] tw:flex-col tw:border tw:border-line tw:bg-page">
      ${ListDetailLayoutComponent.render({
        slots: {
          list: TimelineComponent.render({
            aria: { label: 'Notices' },
            slots: { groups: [{ slots: { heading: 'Today', items: [entryOf('failed', '10:48', { current: true }), entryOf('connection', '10:22')] } }] }
          }),
          detail,
          placeholder: {
            slots: {
              visual: icon('bell'),
              heading: 'Select a notice',
              description: 'What happened, what you can do, and the download or document it’s about.'
            }
          }
        }
      })}
    </div>
  </div>`

export const Surfaces = {
  render: () => showcase(section({
    title: 'Surfaces',
    description: 'Where the pane goes: the popup\'s drill-in under its "Notice" header with Back, the side panel\'s ' +
      'pinned "Selected" section and the Manager\'s detail pane, at most 640px wide. The popup and the side panel draw an ' +
      'xsmall title; the Manager a small one.'
  }, examples(
    // The popup's drill-in is the view's: the header and a plain box at the popup's width stand in for its frame.
    example('Popup · drill-in', html`
      <div class="tw:w-[480px] tw:max-w-[calc(100vw-6rem)] tw:flex tw:flex-col tw:gap-4 tw:border tw:border-line tw:bg-surface tw:px-8 tw:py-6">
        ${SectionHeaderComponent.render({ slots: { title: 'Notice', back: { values: { label: 'Back to notices' } } } })}
        ${NoticeDetailComponent.render(detailOptions(NOTICES.failed, 'popup'))}
      </div>`),
    example('Side panel · pinned "Selected" section (Ns01)', html`
      <div class="tw:w-[400px] tw:max-w-[calc(100vw-6rem)] tw:border tw:border-line tw:bg-page">
        ${SidePanelPinnedAreaComponent.render({
          slots: {
            eyebrow: 'Selected',
            close: { values: { label: 'Close details' } },
            default: NoticeDetailComponent.render(detailOptions(NOTICES.failed, 'sidePanel'))
          }
        })}
      </div>`)),
  example('Manager · detail pane (Nm01)', managerSplit(NoticeDetailComponent.render(detailOptions(NOTICES.failed, 'manager')))))
  )
}

export const LongTexts = {
  name: 'Long texts',
  render: () => showcase(section({
    title: 'Long texts',
    description: 'A long title is cut after two lines; the message is shown in full and wraps. The card cuts the ' +
      'download\'s title and link on one line, and the buttons wrap onto a second row when the side panel runs out of room.'
  }, column(
    example('Manager (Nm13)', pane(MANAGER, NoticeDetailComponent.render(detailOptions(NOTICES.long, 'manager')))),
    example('Side panel', pane(SIDE_PANEL, NoticeDetailComponent.render(detailOptions(NOTICES.long, 'sidePanel')))))
  ))
}
