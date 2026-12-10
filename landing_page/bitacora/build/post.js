import { TAGS } from '../tags.js'
import { UnknownTagError } from './errors.js'
import { FrontMatter } from './front_matter.js'
import { Markdown } from './markdown.js'

/**
 * @typedef {object} PostData what a post's pages render, as the build hands it to them
 * @property {string} slug the post's file name without `.md`
 * @property {string} path its page from the site's root (`bitacora/why-yoleo-exists/`)
 * @property {string} title
 * @property {string} date YYYY-MM-DD
 * @property {string} lede
 * @property {string[]} tags the ids of its tags, in TAGS
 * @property {string} html its body, rendered from Markdown
 * @property {import('./markdown.js').Section[]} sections its body's `##` headings, for its "On this page" menu
 * @property {number} readingMinutes how long it takes to read
 */

/**
 * A Bitácora post: a Markdown file in `landing_page/bitacora/posts/`, its
 * header holding the title, the date, the lede and the tags. Its page is at
 * `bitacora/<slug>/`.
 *
 * @example
 * const post = Post.parse(text, { slug: 'why-yoleo-exists' })
 * post.html // the body as HTML
 */
export class Post {
  /**
   * @param {object} options
   * @param {string} options.slug
   * @param {string} options.title
   * @param {string} options.date YYYY-MM-DD
   * @param {string} options.lede
   * @param {string[]} options.tags
   * @param {string} options.body the Markdown
   * @throws {UnknownTagError} when a tag is not in TAGS
   */
  constructor ({ slug, title, date, lede, tags, body }) {
    tags.forEach((tag) => Post.#validateTagIsKnown(tag, slug))
    Object.assign(this, { slug, title, date, lede, tags, body })
  }

  /**
   * @param {string} text the file's content
   * @param {object} options
   * @param {string} options.slug the file's name without `.md`
   * @returns {Post}
   * @throws {import('./errors.js').FrontMatterError} when the header lacks a field
   * @throws {UnknownTagError} when a tag is not in TAGS
   */
  static parse (text, { slug }) {
    const file = FrontMatter.parse(text, { file: `posts/${slug}.md` })
    return new Post({
      slug,
      title: file.text('title'),
      date: file.date('date'),
      lede: file.text('lede'),
      tags: file.list('tags'),
      body: file.body
    })
  }

  /** @returns {string} the page's address from the site's root */
  get path () {
    return `bitacora/${this.slug}/`
  }

  /** @returns {string} the body rendered from Markdown */
  get html () {
    return new Markdown(this.body).html
  }

  /** @returns {import('./markdown.js').Section[]} its body's `##` headings, in order */
  get sections () {
    return new Markdown(this.body).sections
  }

  /** @returns {number} the minutes its body takes to read */
  get readingMinutes () {
    return new Markdown(this.body).readingMinutes
  }

  /** @returns {PostData} */
  toJSON () {
    const { slug, path, title, date, lede, tags, html, sections, readingMinutes } = this
    return { slug, path, title, date, lede, tags, html, sections, readingMinutes }
  }

  static #validateTagIsKnown (tag, slug) {
    if (TAGS.some(({ id }) => id === tag)) return
    throw new UnknownTagError({
      message: `posts/${slug}.md is tagged "${tag}", which is not one of the tags in landing_page/bitacora/tags.js`,
      file: `posts/${slug}.md`,
      tag
    })
  }
}
