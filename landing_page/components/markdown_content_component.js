import { BaseComponent } from '../../src/lib/ui_framework/index.js'

/**
 * The website's long-form text rendered from Markdown, a Bitácora post or the
 * Impressum and privacy page, in the content font (Literata) at a reading
 * width. The caller places the rendered HTML in the default slot, and this
 * styles the elements Markdown writes, so none of them carries classes of its
 * own: paragraphs, headings (`h2`, `h3`), lists, quotes, links, inline code,
 * and figures with their captions. The page's title stays outside it, a
 * Heading `h1` above.
 *
 * @example
 * html`<article>
 *   ${Ui.Heading.render({ tag: 'h1', size: 'display', slots: { default: post.title } })}
 *   ${Webpage.MarkdownContent.render({ slots: { default: post.body } })}
 * </article>`
 */
export class MarkdownContentComponent extends BaseComponent {
  static {
    this.defaultTag('div', { allowed: ['div'] })
    // One block after another, 24px apart, in the content font at 19/32px.
    this.classes([
      'tw:m-0 tw:flex tw:max-w-[760px] tw:flex-col tw:gap-6 tw:font-content tw:text-[19px] tw:leading-8 tw:text-ink',
      'tw:[&_p]:m-0',
      // A heading opens its part with 16px more above it than between paragraphs.
      'tw:[&_h2]:mt-4 tw:[&_h2]:mb-0 tw:[&_h2]:text-[28px] tw:[&_h2]:leading-[34px] tw:[&_h2]:font-semibold',
      'tw:[&_h3]:mt-2 tw:[&_h3]:mb-0 tw:[&_h3]:text-xl tw:[&_h3]:font-semibold',
      // A link to a heading stops it under the phones' sticky "On this page" menu, and a little below the top wider.
      'tw:[&_:is(h2,h3)]:scroll-mt-16 tw:md:[&_:is(h2,h3)]:scroll-mt-6',
      'tw:[&_ul]:m-0 tw:[&_ul]:list-disc tw:[&_ul]:pl-6 tw:[&_ol]:m-0 tw:[&_ol]:list-decimal tw:[&_ol]:pl-6',
      'tw:[&_blockquote]:m-0 tw:[&_blockquote]:border-l-2 tw:[&_blockquote]:border-edge tw:[&_blockquote]:py-1 ' +
        'tw:[&_blockquote]:pl-6 tw:[&_blockquote]:italic tw:[&_blockquote]:text-ink-muted',
      // Underlined at rest, so a link never depends on colour (WCAG 1.4.1), as Link draws it in content.
      'tw:[&_a]:text-ink tw:[&_a]:underline tw:[&_a]:decoration-1 tw:[&_a]:underline-offset-3 tw:[&_a:hover]:decoration-2 ' +
        'tw:[&_a:focus-visible]:outline-2 tw:[&_a:focus-visible]:outline-offset-2 tw:[&_a:focus-visible]:outline-ink',
      'tw:[&_strong]:font-semibold',
      // The theme has no monospace font: the system's, as on the board.
      'tw:[&_code]:font-[ui-monospace,monospace] tw:[&_code]:text-base tw:[&_code]:border tw:[&_code]:border-line ' +
        'tw:[&_code]:bg-sunk tw:[&_code]:px-1.5 tw:[&_code]:py-px',
      'tw:[&_figure]:my-2 tw:[&_figure]:mx-0 tw:[&_figure]:flex tw:[&_figure]:flex-col tw:[&_figure]:gap-2',
      'tw:[&_img]:block tw:[&_img]:h-auto tw:[&_img]:max-w-full tw:[&_img]:border tw:[&_img]:border-line tw:[&_img]:bg-sunk',
      'tw:[&_figcaption]:font-ui tw:[&_figcaption]:text-sm tw:[&_figcaption]:leading-5 tw:[&_figcaption]:text-hint'
    ].join(' '))
    this.rendersOne('default', { required: true })
  }

  static template () {
    return this.slots.default.render()
  }
}
