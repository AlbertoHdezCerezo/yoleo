import { html } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, section, showcase } from '../../../.storybook/showcase.js'
import DownloadAttempt from './download_attempt_controller.js'
import {
  attemptOptions, CANCELLED, FAILED_AFTER_RETRIES, failedSignIn, failedTooLarge, INTERRUPTED, PAUSED, RUNNING_AGAIN,
  RUNNING_FIRST, SENT, siteDown, STAGES, STEP_STATES
} from './download_boards.js'

export default { title: 'Downloads/DownloadAttempt', parameters: { layout: 'fullscreen' } }

/**
 * A card from a board's attempt.
 *
 * @param {object} attempt
 * @returns {import('lit-html').TemplateResult}
 */
const card = attempt => DownloadAttempt.render(attemptOptions(attempt))

/**
 * As wide as the Manager's detail pane, never wider than a narrow canvas or,
 * from md, than half of it (a light or dark panel). Width classes are
 * written out in full, so Tailwind generates them.
 *
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const pane = (content) => html`<div class="tw:w-[560px] tw:max-w-[calc(100vw-6rem)] tw:md:max-w-[calc(50vw-5rem)]">${content}</div>`

/** A column of cards 24px apart, as DownloadDetail stacks them. */
const stack = (...cards) => html`<div class="tw:flex tw:flex-col tw:gap-6">${cards}</div>`

export const Overview = {
  render: () => showcase(section({
    title: 'DownloadAttempt',
    description: 'One card per attempt at a download: its state, time and facts, a fold row, and the steps it reached, the last ' +
      'one open with its log. The newest attempt starts open; older ones start folded.'
  }, appearances(() => column(
    example('Running · the newest attempt, open', pane(card(RUNNING_FIRST))),
    example('Failed · an older attempt, folded', pane(card(failedSignIn(false))))))))
}

const PLAYGROUND_STEP = (stage, state, detail) => {
  const { tone, icon, word } = STEP_STATES[state]
  return {
    slots: {
      default: STAGES[stage].name,
      leadingVisual: { values: { name: STAGES[stage].icon } },
      descriptions: [{ tone, slots: { icon: { values: { name: icon } }, state: word, default: detail } }]
    }
  }
}

export const Playground = playground(DownloadAttempt, {
  args: {
    state: 'failed',
    open: true,
    showLabel: 'Show steps',
    hideLabel: 'Hide steps',
    slots: {
      heading: 'Attempt 2',
      state: 'Failed',
      time: 'Today, 10:48 · 21 s',
      details: { slots: { items: [{ slots: { term: 'Started by', default: 'You, with Try again' } }, { slots: { term: 'Folder', default: '/YoLeo' } }] } },
      summary: '2 done, stopped at step 3 of 4',
      steps: [
        PLAYGROUND_STEP(0, 'done', '10:48:12 · 2 s · 1 PDF link found'),
        PLAYGROUND_STEP(1, 'done', '10:48:30 · 18 s · 62.4 MB'),
        PLAYGROUND_STEP(2, 'failed', '10:48:31 · 1 s · too large')
      ],
      notReached: { slots: { default: 'Send to your reMarkable', leadingVisual: { values: { name: 'tablet' } }, descriptions: [{ slots: { icon: { values: { name: 'square' } }, default: 'Not reached' } }] } }
    }
  },
  frame: component => pane(component)
})

export const States = {
  render: () => showcase(
    section({
      title: 'Going',
      description: 'A running attempt has an emphasis Label and a bar; paused keeps its bar, muted, and the step where it ' +
        'paused. The stages not reached say "yet".'
    }, column(
      example('Running · first attempt, downloading', pane(card(RUNNING_FIRST))),
      example('Running · third attempt, sending', pane(card(RUNNING_AGAIN))),
      example('Paused', pane(card(PAUSED))),
      example('Interrupted · the browser closed', pane(card(INTERRUPTED)))
    )),
    section({
      title: 'Ended',
      description: 'A finished attempt has no bar. Its details say where it stopped, or where the document was saved.'
    }, column(
      example('Cancelled', pane(card(CANCELLED))),
      example('Failed · a reason a change fixes', pane(card(failedTooLarge(true)))),
      example('Failed · after retrying on its own', pane(card(FAILED_AFTER_RETRIES))),
      example('Sent · on your reMarkable', pane(card(SENT)))
    ))
  )
}

export const ManyAttempts = {
  name: 'Many attempts',
  render: () => showcase(section({
    title: 'Many attempts',
    description: 'Newest first, 24px apart: the newest open with its last step, the older ones folded to their header and ' +
      'summary.'
  }, example('Six attempts · the newest four, all failed', pane(stack(
    card(siteDown(6, '09:41', true)),
    card(siteDown(5, '09:30', false)),
    card(siteDown(4, '09:12', false)),
    card(siteDown(3, '08:55', false)))))))
}
