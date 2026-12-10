import { html } from 'lit-html'
import { playground } from '../../.storybook/playground.js'
import { appearances, example, section, showcase } from '../../.storybook/showcase.js'
import { MarkdownContentComponent } from './markdown_content_component.js'

export default { title: 'Webpage/MarkdownContent', parameters: { layout: 'fullscreen' } }

// What a Markdown renderer writes: plain elements, no classes. MarkdownContent styles them all.
const paragraph = html`
  <p>The reMarkable is the best place I know to read a paper with a pen in hand. Getting the paper onto it was the worst
  part: download the PDF, find it, open the reMarkable app, drag it in, then pick a folder.</p>`

const headings = html`
  <h2>Two clicks, where you found it</h2>
  <p>YoLeo puts a small mark next to every link to a document. Click it and a card opens right there.</p>
  <h3>The card</h3>
  <p>It shows the title, the size and the folder the document will go to.</p>`

const lists = html`
  <p>The first version covers PDFs and EPUBs from any page, with:</p>
  <ul><li>a folder per website;</li><li>size and format checks;</li><li>every download followed in the side panel.</li></ul>
  <p>To send a document:</p>
  <ol><li>click the mark next to its link;</li><li>check the folder;</li><li>press Download.</li></ol>`

const quotesAndCode = html`
  <blockquote><p>The best tool is the one that disappears while you read.</p></blockquote>
  <p>Inline code looks like <code>/YoLeo/Papers</code>, inside a sentence, with <strong>strong words</strong> and
  <a href="https://example.com/bitacora">a link</a> beside it.</p>`

// A stand-in picture drawn in the theme's greys, so the story needs no image file.
const picture = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="200" viewBox="0 0 640 200">' +
  '<rect x="80" y="84" width="120" height="32" fill="#fff" stroke="#1c1b19"/>' +
  '<rect x="260" y="84" width="120" height="32" fill="#74706a" stroke="#1c1b19"/>' +
  '<rect x="440" y="84" width="120" height="32" fill="#fff" stroke="#1c1b19"/></svg>')

const figure = html`
  <figure>
    <img src=${picture} width="640" height="200" alt="A link on a page goes through YoLeo to a reMarkable.">
    <figcaption>From the page, through YoLeo, to your reMarkable.</figcaption>
  </figure>`

const post = html`${paragraph}${headings}${figure}${quotesAndCode}${lists}`

export const Overview = {
  render: () => showcase(
    section({
      title: 'MarkdownContent',
      description: 'Long text rendered from Markdown, in Literata at a reading width: every element it styles, as a Bitácora post uses them.'
    }, appearances(() => MarkdownContentComponent.render({ slots: { default: post } }))))
}

export const Playground = playground(MarkdownContentComponent, { args: { slots: { default: post } } })

export const Paragraphs = {
  render: () => showcase(
    section({ title: 'Paragraphs', description: 'Literata at 19/32px, 24px between blocks.' },
      appearances(() => example('p', MarkdownContentComponent.render({ slots: { default: html`${paragraph}${paragraph}` } })))))
}

export const Headings = {
  render: () => showcase(
    section({ title: 'Headings', description: 'h2 opens a part of the text and h3 a smaller one, each with more room above it.' },
      appearances(() => example('h2 and h3', MarkdownContentComponent.render({ slots: { default: headings } })))))
}

export const Lists = {
  render: () => showcase(
    section({ title: 'Lists', description: 'Bulleted and numbered lists, indented by 24px.' },
      appearances(() => example('ul and ol', MarkdownContentComponent.render({ slots: { default: lists } })))))
}

export const QuotesAndCode = {
  render: () => showcase(
    section({ title: 'Quotes, code and links', description: 'A quote is italic and muted behind a rule; inline code is in the system monospace on the sunk surface; links are always underlined.' },
      appearances(() => example('blockquote, code, strong and a', MarkdownContentComponent.render({ slots: { default: quotesAndCode } })))))
}

export const Figures = {
  render: () => showcase(
    section({ title: 'Figures', description: 'A picture framed in a hairline, its caption under it in the interface font.' },
      appearances(() => example('figure with figcaption', MarkdownContentComponent.render({ slots: { default: figure } })))))
}
