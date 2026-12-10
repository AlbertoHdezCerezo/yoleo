import { Marked } from 'marked'

/** How many words a reader gets through in a minute, for a post's reading time. */
const WORDS_PER_MINUTE = 200

/**
 * @param {import('marked').Token[]} tokens a heading's inline tokens
 * @returns {string} their words, without the Markdown around them
 */
const plainText = (tokens) => tokens.map((token) => (token.tokens ? plainText(token.tokens) : token.text)).join('')

/**
 * @param {string} title
 * @returns {string} an id made of its words: lower case, without accents, a `-` between words ("Qué es" → `que-es`)
 */
const idOf = (title) => title.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Renders every heading with the id its words make, so a page can link to its parts. */
const marked = new Marked({
  renderer: {
    heading ({ tokens, depth }) {
      return `<h${depth} id="${idOf(plainText(tokens))}">${this.parser.parseInline(tokens)}</h${depth}>\n`
    }
  }
})

/**
 * A part of a text: one of its `##` headings, which a page lists in its
 * "On this page" menu.
 */
export class Section {
  /**
   * @param {object} options
   * @param {string} options.id the heading's id, which a link to the part points at
   * @param {string} options.title the heading's words
   */
  constructor ({ id, title }) {
    Object.assign(this, { id, title })
  }
}

/**
 * Text written in Markdown, as a post's body or a release's notes are: its
 * HTML, with an id on every heading, its parts and how long it takes to read.
 *
 * @example
 * const markdown = new Markdown('## Two clicks\n\nWhere you found it.')
 * markdown.html     // '<h2 id="two-clicks">Two clicks</h2>\n<p>Where you found it.</p>\n'
 * markdown.sections // [Section { id: 'two-clicks', title: 'Two clicks' }]
 */
export class Markdown {
  /** @param {string} text the Markdown */
  constructor (text) {
    this.text = text
  }

  /** @returns {string} the text rendered as HTML, each heading with its id */
  get html () {
    return marked.parse(this.text)
  }

  /** @returns {Section[]} its `##` headings, in order */
  get sections () {
    return marked.lexer(this.text)
      .filter(({ type, depth }) => type === 'heading' && depth === 2)
      .map(({ tokens }) => {
        const title = plainText(tokens)
        return new Section({ id: idOf(title), title })
      })
  }

  /** @returns {number} the minutes it takes to read, at least one */
  get readingMinutes () {
    const words = this.text.split(/\s+/).filter(Boolean).length
    return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE))
  }
}
