import { html, render } from 'lit-html'

/**
 * The building blocks of a component's stories: a page of sections, each
 * with a heading and a sentence saying what it shows, and examples that
 * each carry a label. Stories built from them read the same for every
 * component (see "Stories" in docs/design/components.md).
 *
 * @example
 * export const Sizes = {
 *   render: () => showcase(
 *     section({ title: 'Sizes', description: 'Small for badges on icons, medium next to words.' },
 *       examples(
 *         example('Small · 16px', Counter.render({ size: 'small', values: { count: 4 } })),
 *         example('Medium · 20px', Counter.render({ values: { count: 4 } })))))
 * }
 */

/**
 * A story's content: its sections on the page colour, padded, so the
 * component never sits in a corner of the canvas. Use it with the stories'
 * `layout: 'fullscreen'`.
 *
 * @param {...unknown} sections what section() returns
 * @returns {HTMLDivElement}
 */
export const showcase = (...sections) => {
  const container = document.createElement('div')
  render(html`
    <div class="tw:flex tw:min-h-screen tw:flex-col tw:gap-10 tw:bg-page tw:p-6 tw:font-ui tw:text-ink">
      ${sections}
    </div>`, container)
  return container
}

/**
 * One group of examples, with a heading and what it shows.
 *
 * @param {{ title: string, description: string }} heading
 * @param {...unknown} content examples(), appearances() or any template
 * @returns {import('lit-html').TemplateResult}
 */
export const section = ({ title, description }, ...content) => html`
  <section class="tw:flex tw:flex-col tw:gap-4">
    <header class="tw:flex tw:flex-col tw:gap-1">
      <h2 class="tw:m-0 tw:text-lg tw:font-semibold">${title}</h2>
      <p class="tw:m-0 tw:max-w-prose tw:text-sm tw:text-ink-muted">${description}</p>
    </header>
    ${content}
  </section>`

/**
 * A titled group inside a section, for an Overview that shows several
 * kinds of examples at once (variants, sizes, uses).
 *
 * @param {string} title
 * @param {...unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
export const group = (title, ...content) => html`
  <div class="tw:flex tw:flex-col tw:gap-3">
    <h3 class="tw:m-0 tw:text-sm tw:font-semibold">${title}</h3>
    ${content}
  </div>`

/**
 * A row of labelled examples, wrapping on narrow canvases.
 *
 * @param {...unknown} items what example() returns
 * @returns {import('lit-html').TemplateResult}
 */
export const examples = (...items) => html`<div class="tw:flex tw:flex-wrap tw:items-end tw:gap-x-8 tw:gap-y-6">${items}</div>`

/**
 * A stack of labelled examples, one under the other, for examples too wide
 * to sit side by side (headings, paragraphs).
 *
 * @param {...unknown} items what example() returns
 * @returns {import('lit-html').TemplateResult}
 */
export const column = (...items) => html`<div class="tw:flex tw:flex-col tw:gap-6">${items}</div>`

/**
 * One example with its label underneath: the option or state it shows.
 *
 * @param {string} label
 * @param {unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
export const example = (label, content) => html`
  <figure class="tw:m-0 tw:flex tw:flex-col tw:items-start tw:gap-2">
    <div class="tw:flex tw:min-h-10 tw:items-center">${content}</div>
    <figcaption class="tw:text-xs tw:text-ink-muted">${label}</figcaption>
  </figure>`

/**
 * The same content in light and dark side by side, whatever the toolbar's
 * Appearance. The content is a function of the appearance, so each panel
 * renders its own components and ids never repeat.
 *
 * @param {(appearance: 'light' | 'dark') => unknown} content
 * @returns {import('lit-html').TemplateResult}
 */
export const appearances = (content) => html`
  <div class="tw:grid tw:grid-cols-1 tw:border tw:border-line tw:md:grid-cols-2">
    ${['light', 'dark'].map(appearance => html`
      <div data-appearance=${appearance} class="tw:flex tw:flex-col tw:gap-4 tw:bg-page tw:p-5 tw:text-ink">
        <p class="tw:m-0 tw:text-xs tw:font-semibold tw:uppercase tw:tracking-wide tw:text-ink-muted">${appearance === 'light' ? 'Light' : 'Dark'}</p>
        ${content(appearance)}
      </div>`)}
  </div>`
