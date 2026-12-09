import { html, render } from 'lit-html'
import { repeat } from 'lit-html/directives/repeat.js'
import { expect, waitFor } from 'storybook/test'
import { playground } from '../../../../.storybook/playground.js'
import { appearances, example, examples, group, section, showcase } from '../../../../.storybook/showcase.js'
import { LinkMarkComponent } from './link_mark_component.js'

export default { title: 'NewDownload/LinkMark', parameters: { layout: 'fullscreen' } }

const LABEL = 'Send to reMarkable with YoLeo'

/**
 * A web page YoLeo doesn't control, with fonts and colours of its own and a rule that restyles every button.
 * Unlayered page rules beat any layered stylesheet, YoLeo's included; keeping them out is the widget view's
 * (a shadow root or a scoped stylesheet). So the page's rules sit in Tailwind's base layer, below YoLeo's
 * utilities: whatever the mark leaves unset, they show. Its text inherits into the mark all the same.
 */
const PAGE_STYLES = html`<style>
  @layer base {
    .web-page { font: 17px/1.6 Georgia, serif; letter-spacing: 0.01em; text-transform: none; color: #222; background: #fff; }
    [data-appearance="dark"] .web-page { color: #e8e8e8; background: #1b1b1b; }
    .web-page a { color: #1a4fa0; }
    [data-appearance="dark"] .web-page a { color: #9cc0ff; }
    .web-page button {
      font: italic 700 20px/2 "Comic Sans MS", cursive; text-transform: uppercase; letter-spacing: 0.2em;
      padding: 6px 14px; margin: 4px 8px; min-width: 80px; border: 3px dashed #c00; border-radius: 12px;
      background: #fde; color: #c00; box-shadow: 0 2px 6px #0006; vertical-align: baseline;
    }
  }
</style>`

/**
 * A line of the web page: a document link with the mark right after it, as the widget view will place it, floating
 * at the link's top-right corner, and its size note. The link and the note are the page's own markup, not YoLeo's.
 *
 * @param {unknown} mark what LinkMark.render() returns
 * @param {{ title?: string, size?: string }} [link]
 * @returns {import('lit-html').TemplateResult}
 */
const onALine = (mark, { title = 'Attention Is All You Need', size = 'PDF, 2.1 MB' } = {}) => html`
  <p class="web-page tw:m-0 tw:px-3 tw:py-2"><a href="#document">${title}</a>${mark} (${size})</p>`

const mark = (options = {}) => LinkMarkComponent.render({ values: { label: LABEL }, ...options })

/**
 * Focuses a mark as Tab does, so the preview shows its focus ring. Asserts focus, not :focus-visible, which the
 * browser sets only while the preview frame's window has focus.
 */
const focusFirst = async ({ canvasElement }) => {
  const button = canvasElement.querySelector('[data-focus-me] button')
  button.focus()
  await waitFor(() => expect(canvasElement.ownerDocument.activeElement).toBe(button))
}

const states = () => examples(
  example('At rest · a 6px square', onALine(mark())),
  example('Pointed · the pointer on its link', onALine(mark({ pointed: true }))),
  example('Keyboard focus · Tab to it', html`<div data-focus-me class="tw:contents">${onALine(mark())}</div>`),
  example('Card open', onALine(mark({ expanded: true }))))

export const Overview = {
  render: () => showcase(PAGE_STYLES, section({
    title: 'LinkMark',
    description: 'The mark YoLeo draws after each document link on a web page: a 6px ink square at rest, and an ' +
      '18px "Y" button while the pointer is on its link, while it has keyboard focus and while its card is open. ' +
      'One button in every state, named "Send to reMarkable with YoLeo". The light panel\'s third mark is focused.'
  }, appearances(() => group('States', states())))),
  play: focusFirst
}

export const Playground = playground(LinkMarkComponent, {
  args: { label: LABEL },
  frame: component => html`${PAGE_STYLES}${onALine(component)}`
})

/**
 * @param {{ title: string, description: string }} heading
 * @param {(appearance: 'light' | 'dark') => unknown} line one labelled line in each appearance
 * @returns {import('lit-html').TemplateResult}
 */
const stateSection = (heading, line) => section(heading, appearances(appearance => examples(example(heading.title, line(appearance)))))

export const States = {
  render: () => showcase(PAGE_STYLES,
    stateSection({
      title: 'At rest',
      description: 'A 6px ink square floating at the link\'s top-right corner, just outside it, taking no room in ' +
        'the line. No hit area at rest, so the text around it stays clickable.'
    }, () => onALine(mark())),
    stateSection({
      title: 'Pointed',
      description: 'The pointer is on its link, which the view tells it: an 18px ink button with the "Y", grown up ' +
        'and right from the same corner, smoothly. Its invisible 24px hit area appears with it and reaches back ' +
        'over the link\'s corner, so the pointer moves onto it without a gap. Pointing at the mark itself does ' +
        'the same.'
    }, () => onALine(mark({ pointed: true }))),
    stateSection({
      title: 'Keyboard focus',
      description: 'Tab reaches it right after its link: the "Y" button with a 2px ink outline, 2px out. The light ' +
        'one is focused; press Tab to move to the next.'
    }, () => html`<div data-focus-me class="tw:contents">${onALine(mark())}</div>`),
    stateSection({
      title: 'Card open',
      description: 'Its card is open: it stays the "Y" button and says aria-expanded, so focus can come back to it ' +
        'when the card closes.'
    }, () => onALine(mark({ expanded: true })))),
  play: focusFirst
}

const ARTICLE_LINKS = [
  { id: 'attention', title: 'Attention Is All You Need', size: 'PDF, 2.1 MB' },
  { id: 'bert', title: 'BERT: Pre-training of Deep Bidirectional Transformers', size: 'PDF, 760 KB' },
  { id: 'scaling', title: 'Scaling Laws for Neural Language Models', size: 'PDF, 1.4 MB' }
]

/**
 * Wx01's mock article: three links in the page's serif font, a mark after each. The widget view is stood in for:
 * it sets `pointed` while the pointer is on a link, and opens or closes its card (only `expanded` here) when its
 * mark asks.
 *
 * @param {'light' | 'dark'} appearance
 * @returns {HTMLDivElement}
 */
const article = (appearance) => {
  const container = document.createElement('div')
  const state = { pointed: null, open: null }
  // The marks carry no link: the view keeps which link each one belongs to, here by the mark's id.
  const markId = link => `${appearance}-${link.id}-mark`

  const draw = () => render(html`
    <article class="web-page tw:max-w-[60ch] tw:p-5">
      <h3 class="tw:m-0 tw:mb-2 tw:text-xl">Reading list</h3>
      <p class="tw:m-0">This week we read three papers on language models.</p>
      <ul class="tw:m-0 tw:mt-2 tw:pl-5">
        ${repeat(ARTICLE_LINKS, link => link.id, link => html`
          <li><a href="#${appearance}-${link.id}"
                 @mouseenter=${() => point(link.id)} @mouseleave=${() => point(null)}>${link.title}</a>${LinkMarkComponent.render({
              id: markId(link),
              pointed: state.pointed === link.id,
              expanded: state.open === markId(link),
              values: { label: LABEL }
            })} (${link.size})</li>`)}
      </ul>
      <p class="tw:m-0 tw:mt-2"><button type="button">Subscribe</button> to get the next list.</p>
    </article>`, container)

  const point = (id) => {
    state.pointed = id
    draw()
  }
  container.addEventListener('yo-new-download--link-mark:open', ({ target }) => {
    state.open = state.open === target.id ? null : target.id
    draw()
  })

  draw()
  return container
}

export const OnAPage = {
  name: 'On a page',
  render: () => showcase(PAGE_STYLES, section({
    title: 'On a page',
    description: 'Wx01\'s article, in the page\'s own font, with a rule that restyles every button (the ' +
      'Subscribe one): the marks keep their look. Point at a link to wake its mark; press a mark to open or ' +
      'close its card.'
  }, appearances(appearance => article(appearance))))
}
