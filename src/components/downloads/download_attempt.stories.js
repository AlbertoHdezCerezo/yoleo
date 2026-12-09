import { html } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, section, showcase } from '../../../.storybook/showcase.js'
import DownloadAttempt from './download_attempt_controller.js'
import {
  attemptOptions, CANCELLED_ATTEMPT, FAILED_AFTER_RETRIES, FAILED_NO_ACCOUNT, FAILED_SIGN_IN, FAILED_TOO_LARGE,
  INTERRUPTED_ATTEMPT, PAUSED_ATTEMPT, RUNNING_AGAIN, RUNNING_FIRST, SENT_ATTEMPT, siteDown
} from './download_boards.js'

export default { title: 'Downloads/DownloadAttempt', parameters: { layout: 'fullscreen' } }

/**
 * A card from a board's Attempt, as `DownloadAttempt.optionsFor` maps it.
 *
 * @param {import('../../app/models/attempt.js').Attempt} attempt
 * @param {boolean} [open]
 * @returns {import('lit-html').TemplateResult}
 */
const card = (attempt, open) => DownloadAttempt.render(attemptOptions(attempt, open))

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
      'one open with its log. The newest attempt starts open; older ones start folded. Every card here is mapped from an ' +
      'Attempt model by DownloadAttempt.optionsFor.'
  }, appearances(() => column(
    example('Running · the newest attempt, open', pane(card(RUNNING_FIRST))),
    example('Failed · an older attempt, folded', pane(card(FAILED_SIGN_IN, false)))))))
}

// A failed attempt, open; the playground takes the values as arguments of their own.
const { values: PLAYGROUND_VALUES, ...PLAYGROUND_OPTIONS } = attemptOptions(FAILED_TOO_LARGE)

export const Playground = playground(DownloadAttempt, {
  args: { ...PLAYGROUND_VALUES, ...PLAYGROUND_OPTIONS },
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
      example('Paused', pane(card(PAUSED_ATTEMPT))),
      example('Interrupted · the browser closed', pane(card(INTERRUPTED_ATTEMPT)))
    )),
    section({
      title: 'Ended',
      description: 'A finished attempt has no bar. Its details say where it stopped, or where the document was saved. One ' +
        'that failed before its first stage, with no account connected, has only the row of the stages not reached.'
    }, column(
      example('Cancelled', pane(card(CANCELLED_ATTEMPT))),
      example('Failed · a reason a change fixes', pane(card(FAILED_TOO_LARGE))),
      example('Failed · after retrying on its own', pane(card(FAILED_AFTER_RETRIES))),
      example('Failed · no account connected', pane(card(FAILED_NO_ACCOUNT))),
      example('Sent · on your reMarkable', pane(card(SENT_ATTEMPT)))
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
    card(siteDown(6, '09:41')),
    card(siteDown(5, '09:30'), false),
    card(siteDown(4, '09:12'), false),
    card(siteDown(3, '08:55'), false))))))
}

/**
 * At the side panel's narrowest, inside its padding.
 *
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const narrow = (content) => html`<div class="tw:w-[280px]">${content}</div>`

export const Narrow = {
  render: () => showcase(section({
    title: 'Narrow',
    description: 'At 280px, the side panel\'s narrowest: the details and every step\'s state line wrap, so a reason is ' +
      'never cut off, and in a step narrower than 240px each log line\'s time stacks above its message.'
  }, examples(
    example('Failed · the file is too large', narrow(card(FAILED_TOO_LARGE))),
    example('Running · third attempt, sending', narrow(card(RUNNING_AGAIN))))))
}
