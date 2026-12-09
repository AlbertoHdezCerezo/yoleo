import { html } from 'lit-html'
import { playground } from '../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../.storybook/showcase.js'
import { DescriptionListController } from './description_list_controller.js'
import { IconController } from './icon_controller.js'
import { TextController } from './text_controller.js'

export default { title: 'Common/DescriptionList', parameters: { layout: 'fullscreen' } }

// The rows of the sheet's examples, as DescriptionListItem options.
const row = (term, value, options = {}) => ({ ...options, slots: { term, default: value } })

const PAIRING = [
  row('Account', 'alberto@example.com'),
  row('Connected as', 'YoLeo · Chrome on this computer'),
  row('Paired', '24 November 2026, 16:42')
]

// Plain markup stands in for a success Label (#48) in the State value.
const present = html`<span class="tw:inline-flex tw:h-5 tw:items-center tw:border tw:border-success tw:px-1.5 tw:font-ui tw:text-xs tw:font-semibold tw:text-success">Present</span>`

const DOCUMENT = [
  row('Title', 'Attention Is All You Need'),
  row('Author', 'Vaswani et al.'),
  row('Format', 'PDF · 15 pages · 2.1 MB'),
  row('Folder', '/YoLeo/Papers'),
  row('State', present)
]

// Dp20: a download's details in the popup.
const DOWNLOAD = [
  row('Name', 'Attention Is All You Need'),
  row('Folder', '/YoLeo/Papers'),
  row('Format', 'PDF · 1.3 MB · 24 pages'),
  row('Configuration', 'Papers, two columns'),
  row('Started', '4 December 2026, 09:12')
]

// Om01: a document whose source is cut to one line.
const LONG_VALUES = [
  row('Folder', '/YoLeo/Papers/Machine learning/Transformers/Attention and its variants/2017'),
  row('File', 'attention-is-all-you-need-vaswani-shazeer-parmar-uszkoreit-jones-gomez-kaiser-polosukhin.pdf'),
  row('Sent', '4 December 2026, 09:13'),
  row('Source', 'https://arxiv.org/pdf/1706.03762v7.pdf?download=true&from=yoleo-browser-extension', { truncate: true })
]

const GERMAN = [
  row('Konto', 'alberto@example.com'),
  row('Verbunden als', 'YoLeo · Chrome auf diesem Computer'),
  row('Konfiguration', 'Papers, zwei Spalten'),
  row('Gekoppelt', '24. November 2026, 16:42')
]

/**
 * A list at the sheet's width, never wider than a narrow canvas. Width
 * classes are passed written out in full, so Tailwind generates them.
 *
 * @param {string} width a `tw:w-[…]` class
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
const box = (width, content) => html`<div class="${width} tw:max-w-[calc(100vw-6rem)]">${content}</div>`

const list = (items, options = {}) => DescriptionListController.render({ ...options, slots: { items } })

const german = (options) => html`<div lang="de">${list(GERMAN, options)}</div>`

// PairS4: the pairing's mini card. Plain markup stands in for Card (#51),
// which decides whether a card is a landmark; here it is a plain box, so the
// light and dark copies are not two landmarks with one name.
const miniCard = () => html`
  <div class="tw:border tw:border-success tw:bg-surface">
    <div class="tw:flex tw:items-center tw:gap-3 tw:border-b tw:border-success tw:bg-success-tint tw:px-4 tw:py-3">
      <span class="tw:flex tw:size-7 tw:items-center tw:justify-center tw:bg-success tw:text-success-on">${IconController.render({ values: { name: 'check' } })}</span>
      ${TextController.render({ font: 'ui', weight: 'semibold', tone: 'success', slots: { default: 'Connected to your reMarkable account' } })}
    </div>
    <div class="tw:px-4 tw:py-3">${list(PAIRING)}</div>
  </div>`

const overview = () => html`
  ${group('Columns', examples(example('Medium · the default', box('tw:w-[300px]', list(PAIRING)))))}
  ${group('Divided', examples(example('A line between rows', box('tw:w-[300px]', list(DOCUMENT, { divided: true })))))}
  ${group('Stacked', examples(example('Label above value', box('tw:w-[260px]', list(PAIRING, { layout: 'stacked' })))))}
  ${group('Small', examples(example('Popup, side panel and Manager', box('tw:w-[300px]', list(DOWNLOAD, { size: 'small' })))))}
  ${group('In a card', examples(example('The pairing\'s mini card', box('tw:w-[300px]', miniCard()))))}`

export const Overview = {
  render: () => showcase(section({
    title: 'DescriptionList',
    description: 'Label and value pairs in a <dl>: the label in the interface font, muted; the value in the content font. ' +
      'Screen readers announce each label with its value.'
  }, appearances(overview)))
}

export const Playground = playground(DescriptionListController, {
  args: { slots: { items: DOCUMENT.slice(0, 4) } },
  frame: (component) => box('tw:w-[440px]', component)
})

export const Columns = {
  render: () => showcase(section({
    title: 'Columns',
    description: 'The default, from about 320px wide. The label column is as wide as the longest label, up to 40% of the list, ' +
      'so the labels line up across rows. A value can be a template, such as a state label.'
  }, examples(
    example('The pairing account', box('tw:w-[440px]', list(PAIRING))),
    example('A document, its state a template', box('tw:w-[440px]', list(DOCUMENT))))))
}

export const Divided = {
  render: () => showcase(section({
    title: 'Divided',
    description: 'A line between rows and above the first, with 10px of padding instead of the row gap.'
  }, examples(example('Divided · 560px', box('tw:w-[560px]', list(DOCUMENT, { divided: true }))))))
}

export const Stacked = {
  render: () => showcase(section({
    title: 'Stacked',
    description: 'Each label above its value, for places narrower than about 320px. It can be divided too.'
  }, examples(
    example('Stacked · 260px', box('tw:w-[260px]', list(PAIRING, { layout: 'stacked' }))),
    example('Stacked and divided · 260px', box('tw:w-[260px]', list(PAIRING, { layout: 'stacked', divided: true }))))))
}

export const Small = {
  render: () => showcase(section({
    title: 'Small',
    description: '12px labels and 14px values, for the popup, the side panel and the Manager\'s details, as on Dp20.'
  }, examples(
    example('Small · a download\'s details', box('tw:w-[340px]', list(DOWNLOAD, { size: 'small' }))),
    example('Medium · for comparison', box('tw:w-[340px]', list(DOWNLOAD))))))
}

export const InACard = {
  render: () => showcase(section({
    title: 'In a card',
    description: 'The pairing\'s mini card on PairS4: the medium size, under a header that says the pairing worked.'
  }, examples(example('PairS4 · medium, 460px', box('tw:w-[460px]', miniCard())))))
}

export const LongValues = {
  render: () => showcase(section({
    title: 'Long values',
    description: 'Long values wrap, breaking inside paths and links, so nothing overflows. A row with truncate cuts its value ' +
      'to one line with "…", as Om01 does with the source link; the full text stays for screen readers.'
  }, column(
    example('Wrapping folder and file, the source truncated', box('tw:w-[360px]', list(LONG_VALUES, { size: 'small' }))),
    example('Stacked', box('tw:w-[260px]', list(LONG_VALUES, { size: 'small', layout: 'stacked' }))))))
}

export const GermanLabels = {
  render: () => showcase(section({
    title: 'German labels',
    description: 'The label column grows to fit the longest label, so "Konfiguration" and "Verbunden als" need no width of their own. ' +
      'Past 40% of the list, labels wrap.'
  }, examples(
    example('Medium · 440px', box('tw:w-[440px]', german())),
    example('Small · 300px', box('tw:w-[300px]', german({ size: 'small' }))),
    example('Small · 200px, labels wrap at 40%', box('tw:w-[200px]', german({ size: 'small' }))))))
}

export const Dark = {
  globals: { appearance: 'dark' },
  render: () => showcase(section({
    title: 'Dark',
    description: 'Every layout and size on a dark page. Colours are theme tokens, so the list follows the appearance.'
  }, overview()))
}
