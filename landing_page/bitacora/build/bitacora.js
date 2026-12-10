import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { TAGS } from '../tags.js'
import { GeneratedPage } from './generated_page.js'
import { Post } from './post.js'
import { Release } from './release.js'

/** Newest first; a date is YYYY-MM-DD, so the text sorts as the date does. */
const newestFirst = (a, b) => b.date.localeCompare(a.date)

/**
 * A tag that posts carry, and how many do: the index's and the tag pages'
 * list of tags.
 */
export class TagCount {
  /**
   * @param {object} options
   * @param {string} options.id the tag's id, in TAGS
   * @param {string} options.name its name, as readers see it
   * @param {number} options.count how many posts carry it
   */
  constructor ({ id, name, count }) {
    Object.assign(this, { id, name, count })
  }
}

const markdownFiles = (folder) => readdirSync(folder).filter((name) => name.endsWith('.md')).sort()

/**
 * The Bitácora: the posts and the release notes written as Markdown in
 * `landing_page/bitacora/posts/` and `releases/`, newest first, and the pages
 * the build makes of them.
 *
 * @example
 * const bitacora = Bitacora.read('landing_page/bitacora')
 * bitacora.pages // the index, one page per post and one per tag in use
 */
export class Bitacora {
  /**
   * @param {object} options
   * @param {Post[]} options.posts
   * @param {Release[]} options.releases
   */
  constructor ({ posts, releases }) {
    this.posts = [...posts].sort(newestFirst)
    this.releases = [...releases].sort(newestFirst)
  }

  /**
   * Reads every Markdown file in the folder's `posts/` and `releases/`.
   *
   * @param {string} folder the Bitácora's folder, `landing_page/bitacora`
   * @returns {Bitacora}
   * @throws {import('./errors.js').FrontMatterError} when a file's header is missing or lacks a field
   * @throws {import('./errors.js').UnknownTagError} when a post's tag is not in TAGS
   */
  static read (folder) {
    const read = (subfolder, name) => readFileSync(join(folder, subfolder, name), 'utf8')
    return new Bitacora({
      posts: markdownFiles(join(folder, 'posts'))
        .map((name) => Post.parse(read('posts', name), { slug: name.replace(/\.md$/, '') })),
      releases: markdownFiles(join(folder, 'releases'))
        .map((name) => Release.parse(read('releases', name), { file: `releases/${name}` }))
    })
  }

  /** @returns {typeof TAGS[number][]} the tags at least one post carries, in TAGS' order */
  get tagsInUse () {
    return TAGS.filter(({ id }) => this.postsTagged(id).length > 0)
  }

  /** @returns {TagCount[]} each tag in use and how many posts carry it, in TAGS' order */
  get tagCounts () {
    return this.tagsInUse.map(({ id, name }) => new TagCount({ id, name, count: this.postsTagged(id).length }))
  }

  /**
   * @param {string} tag a tag's id
   * @returns {Post[]} the posts that carry it, newest first
   */
  postsTagged (tag) {
    return this.posts.filter(({ tags }) => tags.includes(tag))
  }

  /** @returns {GeneratedPage[]} the index, one page per post and one per tag in use */
  get pages () {
    return [
      GeneratedPage.index(this),
      ...this.posts.map((post, index) => GeneratedPage.post(post, { newer: this.posts[index - 1] ?? null, older: this.posts[index + 1] ?? null })),
      ...this.tagsInUse.map((tag) => GeneratedPage.tag(tag, { posts: this.postsTagged(tag.id), tags: this.tagCounts }))
    ]
  }
}
