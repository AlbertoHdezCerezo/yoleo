import { html } from 'lit-html'
import { appearances, column, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { ListController } from './list_controller.js'
import { ListItemDescriptionController } from './list_item_description_controller.js'
import StateLabel from './state_label.js'
import { TextController } from './text_controller.js'

// No Playground: StateLabel is not a component, only the options it gives a ListItemDescription.
export default { title: 'Common/StateLabel', parameters: { layout: 'fullscreen' } }

/**
 * Every state of one kind, with the words and facts the boards show. A view passes its own, translated.
 *
 * @typedef {object} Kind
 * @property {string} title
 * @property {string} factory the StateLabel factory that knows the kind's states
 * @property {[string, string, string][]} states each state's key, word and facts
 */

/** @type {Kind[]} */
const KINDS = [
  {
    title: 'Downloads',
    factory: 'forDownload',
    states: [
      ['reading', 'Reading', 'letters.example.org'],
      ['sending', 'Sending', '3.1 of 4.8 MB · /YoLeo'],
      ['queued', 'Queued', 'PDF · 4.8 MB · /YoLeo'],
      ['paused', 'Paused', 'PDF · 3.1 of 4.8 MB · /YoLeo'],
      ['cancelled', 'Cancelled', 'PDF · 4.8 MB · 10:48'],
      ['interrupted', 'Interrupted', 'Trying again at 10:52'],
      ['failed', 'Failed', 'PDF · /YoLeo · 10:48'],
      ['onYourRemarkable', 'On your reMarkable', 'PDF · 12 pages · 2 h ago']
    ]
  },
  {
    title: 'Documents',
    factory: 'forDocument',
    states: [
      ['onYourRemarkable', 'On your reMarkable', 'PDF · 12 pages · /YoLeo'],
      ['nearing50Days', 'Nearing 50 days', 'Downloaded 46 days ago'],
      ['gone', 'Gone from your reMarkable', 'Downloaded 3 Nov'],
      ['untraceable', 'No longer traceable', 'Downloaded 12 Sep']
    ]
  },
  {
    title: 'Notices',
    factory: 'forNotice',
    states: [
      ['onYourRemarkable', 'On your reMarkable', 'Quarterly letter, Q3 · 10:48'],
      ['failed', 'Failed', 'Annual report 2025 · 10:41'],
      ['downloadsWaiting', 'Downloads waiting', '3 waiting for the cloud · 10:30'],
      ['connection', 'Connection', 'The reMarkable cloud is not answering · 10:22'],
      ['nearing50Days', 'Nearing 50 days', '2 documents · yesterday'],
      ['accessWithdrawn', 'Access withdrawn', 'Connect YoLeo again · 2 Dec']
    ]
  },
  {
    title: 'Batch outcomes',
    factory: 'forOutcome',
    states: [
      ['succeeded', '2 queued', 'Slides from the talk, Reading list for the seminar'],
      ['failed', '1 couldn’t', 'Quarterly letter, Q3: the website refused access (403)']
    ]
  },
  {
    title: 'Attempt steps',
    factory: 'forStep',
    states: [
      ['done', 'Done', '11:02:13 · 6 s'],
      ['running', 'Sending', 'since 11:02:15 · 64%'],
      ['paused', 'Paused', '11:41:16 · 14 s'],
      ['interrupted', 'Interrupted', '09:12:22 · at 49%'],
      ['cancelled', 'Cancelled', '11:41:09 · 7 s'],
      ['failed', 'Failed', '10:48:13 · 1 s · the file is too large']
    ]
  }
]

/**
 * A state's line options, as a view asks for them.
 *
 * @param {Kind} kind
 * @param {[string, string, string]} state its key, word and facts
 * @returns {object} a ListItemDescription's options
 */
const optionsFor = ({ factory }, [key, word, facts]) => StateLabel[factory](key).descriptionWith({ word, facts })

/**
 * Every state's line options of a kind.
 *
 * @param {Kind} kind
 * @returns {object[]}
 */
const linesOf = kind => kind.states.map(state => optionsFor(kind, state))

/** Lines on their own, stacked as a ListItem stacks them: a flex column with a 6px gap. */
const lines = (...options) => html`
  <div class="tw:flex tw:flex-col tw:gap-1.5">${options.map(option => ListItemDescriptionController.render(option))}</div>`

/** Lines at a narrow details column's width, never wider than the canvas. */
const narrow = content => html`<div class="tw:w-[320px] tw:max-w-[calc(100vw-6rem)]">${content}</div>`

export const Overview = {
  render: () => showcase(section({
    title: 'StateLabel',
    description: 'How each state of a download, a document, a notice, a batch outcome or an attempt step looks at the start of a line of facts: its ' +
      'tone and its icon, before the word the view passes. Not a component: it gives a ListItemDescriptionController its options.'
  }, appearances(() => KINDS.map(kind => group(kind.title, narrow(lines(...linesOf(kind))))))))
}

/** One state's line, labelled with the state's key. */
const labelled = (kind, state) => example(state[0], narrow(lines(optionsFor(kind, state))))

export const StatesByKind = {
  name: 'States by kind',
  render: () => showcase(...KINDS.map(kind => section({
    title: kind.title,
    description: `StateLabel.${kind.factory}(state), each line labelled with the state it is asked for.`
  }, examples(...kind.states.map(state => labelled(kind, state))))))
}

/** Rows in a ListController, as they always sit, 440px wide at most. */
const rows = (label, items) => html`
  <div class="tw:w-[440px] tw:max-w-[calc(100vw-6rem)] tw:border-t tw:border-line">${ListController.render({ aria: { label }, slots: { items } })}</div>`

/** A row with its state's line under its title. */
const row = (id, title, description) => ({ id, slots: { default: title, descriptions: [description] } })

/**
 * A surface at its width, never wider than a narrow canvas. Width classes are passed written out in full, so Tailwind
 * generates them.
 *
 * @param {string} width a `tw:w-[…]` class
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const pane = (width, content) => html`
  <div class="${width} tw:max-w-[calc(100vw-6rem)] tw:border tw:border-line tw:bg-surface tw:p-6">
    <div class="tw:flex tw:flex-col tw:gap-3">${content}</div>
  </div>`

const title = words => TextController.render({ size: 'large', weight: 'semibold', slots: { default: words } })

const failed = StateLabel.forDownload('failed')
const sent = StateLabel.forOutcome('succeeded')
const couldNot = StateLabel.forOutcome('failed')

export const InUse = {
  name: 'In use',
  render: () => showcase(
    section({
      title: 'In rows',
      description: 'A state\'s line under each row\'s title, in a ListItem\'s descriptions: downloads as in Dp01, ' +
        'documents as in Op01 and notices as in Nm01.'
    }, examples(
      example('Downloads · Dp01', rows('Downloads', [
        row('in-use-sending', 'Annual report 2025', StateLabel.forDownload('sending').descriptionWith({ word: 'Sending', facts: '3.1 of 4.8 MB · /YoLeo' })),
        row('in-use-queued', 'Slides from the talk', StateLabel.forDownload('queued').descriptionWith({ word: 'Queued', facts: 'PDF · 2.2 MB · /YoLeo' })),
        row('in-use-failed', 'Quarterly letter, Q3', failed.descriptionWith({ word: 'Failed', facts: 'PDF · /YoLeo · 10:48' })),
        row('in-use-sent', 'Reading list for the seminar', StateLabel.forDownload('onYourRemarkable').descriptionWith({ word: 'On your reMarkable', facts: 'PDF · 12 pages · 2 h ago' }))
      ])),
      example('Documents · Op01', rows('Documents', [
        row('in-use-document', 'Reading list for the seminar', StateLabel.forDocument('onYourRemarkable').descriptionWith({ word: 'On your reMarkable', facts: 'PDF · 12 pages · /YoLeo' })),
        row('in-use-nearing', 'Annual report 2024', StateLabel.forDocument('nearing50Days').descriptionWith({ word: 'Nearing 50 days', facts: 'Downloaded 46 days ago' })),
        row('in-use-gone', 'Conference programme', StateLabel.forDocument('gone').descriptionWith({ word: 'Gone from your reMarkable', facts: 'Downloaded 3 Nov' }))
      ])),
      example('Notices · Nm01', rows('Notices', [
        row('in-use-notice-failed', 'Annual report 2025 could not be read', StateLabel.forNotice('failed').descriptionWith({ word: 'Failed', facts: '10:41' })),
        row('in-use-connection', 'The reMarkable cloud is not answering', StateLabel.forNotice('connection').descriptionWith({ word: 'Connection', facts: '10:22' })),
        row('in-use-withdrawn', 'YoLeo can no longer reach your reMarkable', StateLabel.forNotice('accessWithdrawn').descriptionWith({ word: 'Access withdrawn', facts: '2 Dec' }))
      ])))),
    section({
      title: 'On its own',
      description: 'The same lines outside any row, stacked with a row\'s 6px gap: a download\'s details in the ' +
        'Manager and a finished batch in the popup. A caller adds its own options next to the state\'s.'
    }, column(
      example('Manager · a download\'s details · 640px, as Dm01', pane('tw:w-[640px]', html`
        ${title('Quarterly letter, Q3')}
        ${lines(
          failed.descriptionWith({ word: 'Failed', facts: 'PDF · /YoLeo · 10:48' }),
          { wrap: true, slots: { default: 'The website refused access (403), so the page could not be read.' } })}`)),
      example('Popup · a finished batch · 480px, as Dp15', pane('tw:w-[480px]', html`
        ${TextController.render({ font: 'ui', weight: 'semibold', slots: { default: 'Sent again: 2 of 3' } })}
        ${lines(
          sent.descriptionWith({ word: '2 queued', facts: 'Slides from the talk, Reading list for the seminar' }),
          couldNot.descriptionWith({ word: '1 couldn’t', facts: 'Quarterly letter, Q3: the website refused access (403)' }))}`))
    ))
  )
}
