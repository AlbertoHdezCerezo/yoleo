/** The feed's title and description, as a reader lists it. */
const TITLE = 'The Bitácora · YoLeo'
const DESCRIPTION = "YoLeo's log book: what changes in each release, and notes on how YoLeo is made."

const escapeXml = (text) => text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`)

/** RSS's date: Tue, 01 Dec 2026 00:00:00 GMT. */
const rssDate = (date) => new Date(`${date}T00:00:00Z`).toUTCString()

/**
 * One entry of the feed: a post, or a release's notes.
 */
class FeedItem {
  /**
   * @param {object} options
   * @param {string} options.title
   * @param {string} options.link its absolute address
   * @param {string} options.date YYYY-MM-DD
   * @param {string} options.description
   */
  constructor ({ title, link, date, description }) {
    Object.assign(this, { title, link, date, description })
  }

  /** @returns {string} its `<item>` */
  get xml () {
    return `    <item>
      <title>${escapeXml(this.title)}</title>
      <link>${escapeXml(this.link)}</link>
      <guid isPermaLink="true">${escapeXml(this.link)}</guid>
      <pubDate>${rssDate(this.date)}</pubDate>
      <description>${escapeXml(this.description)}</description>
    </item>`
  }
}

/**
 * The Bitácora's RSS 2.0 feed, `feed.xml` at the site's root: its posts and
 * its releases, newest first. A reader fetches it; the site never knows who.
 *
 * @example
 * new Feed({ bitacora, siteUrl: 'https://albertohdezcerezo.github.io/yoleo/' }).xml
 */
export class Feed {
  /**
   * @param {object} options
   * @param {import('./bitacora.js').Bitacora} options.bitacora
   * @param {string} options.siteUrl the site's absolute address, ending in `/`
   */
  constructor ({ bitacora, siteUrl }) {
    this.bitacora = bitacora
    this.siteUrl = siteUrl
  }

  /** @returns {FeedItem[]} the posts and the releases, newest first */
  get items () {
    const link = (path) => new URL(path, this.siteUrl).href
    return [
      ...this.bitacora.posts.map((post) => new FeedItem({ title: post.title, link: link(post.path), date: post.date, description: post.lede })),
      ...this.bitacora.releases.map((release) => new FeedItem({
        title: `YoLeo ${release.version}: ${release.title}`,
        link: link(release.path),
        date: release.date,
        description: `${release.highlights.join('. ')}.`
      }))
    ].sort((a, b) => b.date.localeCompare(a.date))
  }

  /** @returns {string} the feed's XML */
  get xml () {
    return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(TITLE)}</title>
    <link>${escapeXml(new URL('bitacora/', this.siteUrl).href)}</link>
    <description>${escapeXml(DESCRIPTION)}</description>
    <language>en</language>
${this.items.map((item) => item.xml).join('\n')}
  </channel>
</rss>
`
  }
}
