import { html } from 'lit-html'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, column, example, examples, group, section, showcase } from '../../../../.storybook/showcase.js'
import { TextComponent } from './text_component.js'

export default { title: 'Ui/Text', parameters: { layout: 'fullscreen' } }

// The sheet's samples, by font and size, with the size and line height it gives each.
const SAMPLES = {
  content: [
    ['large', '16/26', 'YoLeo places the document in /YoLeo on your reMarkable. You can change the folder for this website in its site configuration.'],
    ['medium', '14/22', 'A paper on sequence transduction models based entirely on attention mechanisms, dispensing with recurrence and convolutions.'],
    ['mediumSmall', '13/20', 'Saved as /YoLeo/Quarterly letter, Q3'],
    ['small', '12/18', 'Vaswani, Shazeer, Parmar et al. · arxiv.org · 23 Nov 2026, 14:32'],
    ['xsmall', '11/14', '09:32']
  ],
  ui: [
    ['large', '16/24', 'Enter the code shown on my.remarkable.com to pair YoLeo.'],
    ['medium', '14/20', 'The website refused the download. Try again, or open the link to check it.'],
    ['mediumSmall', '13/20', 'You can open it on your reMarkable once it syncs.'],
    ['small', '12/16', 'Folder'],
    ['xsmall', '11/14', '09:32']
  ]
}
const WEIGHTS = ['normal', 'medium', 'semibold']
const TONES = ['default', 'muted', 'hint', 'success', 'attention', 'danger']
const SIZES_IN_A_COLUMN = ['1.1 MB', '12.8 MB', '418.0 KB']
const LONG_TEXTS = [
  ['English', 'Proceedings of the 2025 Conference on Empirical Methods in Natural Language Processing, volume 2.pdf'],
  ['German', 'Tagungsband der Konferenz über empirische Methoden der Verarbeitung natürlicher Sprache 2025, Band 2.pdf'],
  ['A name without spaces', 'Vaswani_Shazeer_Parmar_Uszkoreit_Jones_Gomez_Kaiser_Polosukhin_Attention_Is_All_You_Need_1706.03762v7.pdf']
]
const LANGUAGES = [
  ['English', 'Download to reMarkable', '2.2 MB · 23 Nov 2026'],
  ['German', 'Auf das reMarkable herunterladen', '2,2 MB · 23. Nov. 2026'],
  ['French', 'Télécharger sur la reMarkable', '2,2 Mo · 23 nov. 2026'],
  ['Spanish', 'Descargar en la reMarkable', '2,2 MB · 23 nov 2026']
]

const sizesIn = (font) => column(SAMPLES[font].map(([size, measures, sample]) =>
  example(`${size} · ${measures}`, TextComponent.render({ tag: 'p', font, size, classes: 'tw:max-w-xl', slots: { default: sample } }))))

const weights = () => examples(...WEIGHTS.map(weight =>
  example(weight, TextComponent.render({ font: 'ui', weight, slots: { default: 'Download to reMarkable' } }))))

const tones = () => examples(...TONES.map(tone =>
  example(tone, TextComponent.render({ font: 'ui', tone, slots: { default: tone } }))))

const sizesColumn = (tabular) => html`
  <div class="tw:flex tw:flex-col tw:items-end tw:w-24">
    ${SIZES_IN_A_COLUMN.map(size => TextComponent.render({ tabular, slots: { default: size } }))}
  </div>`

const numbers = () => examples(
  example('tabular: true', sizesColumn(true)),
  example('tabular: false', sizesColumn(false)))

const boxed = (content) => html`<div class="tw:w-64">${content}</div>`

const longTexts = () => column(LONG_TEXTS.map(([name, text]) => examples(
  example(`oneLine · ${name}`, boxed(TextComponent.render({ tag: 'p', truncate: 'oneLine', slots: { default: text } }))),
  example(`twoLines · ${name}`, boxed(TextComponent.render({ tag: 'p', size: 'large', truncate: 'twoLines', slots: { default: text } }))))))

export const Overview = {
  render: () => showcase(
    section({
      title: 'Text',
      description: 'Any run of text: Literata for content, Instrument Sans for the interface, with a size, a weight, a tone, tabular figures and truncation.'
    }, appearances(() => html`
      ${group('Content text', sizesIn('content'))}
      ${group('Interface text', sizesIn('ui'))}
      ${group('Weight', weights())}
      ${group('Tone', tones())}
      ${group('Numbers', numbers())}
      ${group('Long texts', longTexts())}`)))
}

export const Playground = playground(TextComponent, { args: { slots: { default: SAMPLES.content[1][2] } } })

export const ContentText = {
  render: () => showcase(
    section({ title: 'Content text', description: 'Literata, for names, descriptions and metadata values.' }, sizesIn('content')))
}

export const InterfaceText = {
  render: () => showcase(
    section({
      title: 'Interface text',
      description: 'Instrument Sans, for messages and field hints. Each size’s tighter interface line height applies through data-font="ui".'
    }, sizesIn('ui')))
}

export const WeightAndTone = {
  render: () => showcase(
    section({ title: 'Weight', description: 'Hierarchy comes from weight and tone before size.' }, weights()),
    section({
      title: 'Tone',
      description: 'Theme tokens only, so every tone passes 4.5:1 in light and dark. The state tones never carry meaning alone.'
    }, appearances(tones)))
}

export const Numbers = {
  render: () => showcase(
    section({ title: 'Numbers', description: 'Tabular figures line sizes and dates up in a right-aligned column.' }, numbers()))
}

export const LongTexts = {
  render: () => showcase(
    section({
      title: 'Long texts',
      description: 'Cut with … only visually: the DOM keeps the whole text and there is no title attribute. The view shows the full text where the item opens.'
    }, longTexts()))
}

export const RoomForFourLanguages = {
  render: () => showcase(
    section({ title: 'Room for four languages', description: 'The same line in English, German, French and Spanish (CU-1).' },
      examples(...LANGUAGES.map(([language, action, details]) => example(language, boxed(html`
        <div class="tw:flex tw:flex-col tw:gap-1">
          ${TextComponent.render({ font: 'ui', slots: { default: action } })}
          ${TextComponent.render({ size: 'small', tone: 'muted', tabular: true, slots: { default: details } })}
        </div>`))))))
}
