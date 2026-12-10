# Website (landing_page/)

YoLeo's public website: what YoLeo is, where to get it, the Bitácora and the legal pages. It lives in this repository, next to the extension, and is built with Vite into static files. Ticket: [#386](https://github.com/AlbertoHdezCerezo/yoleo/issues/386), milestone [Website](https://github.com/AlbertoHdezCerezo/yoleo/milestone/5). The design is the website canvas, page "Detailed design" (Landing, Blog, Post and Legal artboards, light, dark and phone).

```
landing_page/
  vite.config.js                 the build: one page per index.html under landing_page/
  styles.css                     YoLeo's stylesheet (src/app/styles/yoleo.css), Graphite Galley
  index.html, landing.js         the landing page, at /
  components/                    the site's components, namespace Webpage, each with its story
    page_component.js            Webpage.Page: strip, header, the page's main, store band, footer
    independence_strip_component.js  the strip at the very top of every page (CP-3)
    header_component.js          the name, the sections, "Add to your browser"; SiteMenu on phones
    site_menu_component.js       the Menu button and its sheet of links, on phones
    store_band_component.js      the dark band with the store links, #install
    footer_component.js          what YoLeo is and is not (CP-3), the site's and the legal links
    callout_component.js         Webpage.Callout: a step of a guided tour in ink, pointing at its target, with a Button that moves on
    disclosure_component.js      a heading that opens and closes its content: About's questions, "On this page" on phones
    disclosure_group_component.js  Disclosures that keep one open at a time
    hero_component.js            Webpage.Hero: the landing page's top, the headline, the two buttons and the guided demo
    hero_demo_component.js       Webpage.HeroDemo: the extension's own card sending a document in five steps, fed by a scripted Downloads.Preview
    markdown_content_component.js  Webpage.MarkdownContent: long text rendered from Markdown (Bitácora posts, the legal page), in Literata at a reading width
    section_nav_component.js     Webpage.SectionNav: a text page's parts, a sticky sidebar (a sticky "On this page" menu on phones)
    bitacora_component.js        Webpage.Bitacora: the landing page's Bitácora section, the newest releases beside the newest posts
    post_summary_component.js    Webpage.PostSummary: a post in a list: date, reading time, title, lede, tags
    release_summary_component.js Webpage.ReleaseSummary: a release in a list: version, date, highlights, its notes on the index
    tag_link_component.js        Webpage.TagLink: a tag as a link to its page, with an optional count
  bitacora/                      the Bitácora: its Markdown and the build that makes pages of it (see "The Bitácora")
    posts/<slug>.md              a post: title, date, lede and tags in its header
    releases/<version>.md        a release's notes: version, date, title and highlights in its header
    tags.js                      TAGS, the only tags a post can carry
    pages/                       each of the Bitácora's pages: its content and its start function, with the data the build gives it, and its story
    build/                       the Vite plugin (Node only): reads the Markdown, renders it with marked, serves the pages, writes feed.xml
  lib/
    start_page.js                startPage(content): registers the components, renders a Webpage.Page with content() into the body
    stores.js                    STORES, the three store links (placeholders until release); INSTALL_ID, the band's id
    container.js                 CONTAINER: the width and side gutters every band lines up to
    paths.js                     pathTo(path): a page's address from the site's root
    dates.js                     formatDate(date): a date written out, 1 December 2026
dist/landing_page/               what npm run build:landing-page writes (not committed)
.github/workflows/landing_page.yml  builds, checks and publishes the site to GitHub Pages
```

## Commands

```bash
npm run dev:landing-page     # the site on http://localhost:5173, reloading on every change
npm run build:landing-page   # the static site in dist/landing_page
```

Both run Vite with `landing_page/vite.config.js` from the repository's root, so Tailwind and PostCSS read the same configuration as the extension and Storybook (`postcss.config.js`, `src/app/styles/`).

## Pages

Every `index.html` under `landing_page/` is a page, at the address of its folder: `landing_page/index.html` is `/`, `landing_page/legal/index.html` would be `/legal/`. Adding a page is adding its `index.html` and its entry script; the build finds it. The Bitácora's pages are the exception: they are made from its Markdown (see "The Bitácora"). A page's script imports the fonts and the stylesheet and calls `startPage()` with a function that returns what the page shows (called once the components are registered, since a component can't render before):

```js
// landing_page/landing.js
import '../src/app/styles/fonts.js'
import './styles.css'
import { HeroComponent } from './components/hero_component.js'
import { startPage } from './lib/start_page.js'

startPage(() => HeroComponent.render({ id: 'hero' }))
```

`content` is a function: `startPage()` calls it once the components are registered, since rendering a component needs its identifier.

The pages are rendered in the browser with lit-html, as the extension's are. Without JavaScript a page shows only its `<noscript>` line, which repeats the independence statement.

Links between pages go through `pathTo()` (`pathTo('bitacora/')`, `pathTo('#features')`), which starts them at the site's root on its host (`import.meta.env.BASE_URL`), so the site can be served from a subfolder.

## The Bitácora

The blog and the release notes, written as Markdown in `landing_page/bitacora/`, and turned into pages at build time. Ticket: [#395](https://github.com/AlbertoHdezCerezo/yoleo/issues/395); the designed pages are [#396](https://github.com/AlbertoHdezCerezo/yoleo/issues/396).

**Writing.** A post is `posts/<slug>.md`, a release's notes `releases/<version>.md`, each opening with a header between `---` lines. The header is a fixed, small subset of YAML, read by a parser of our own (`build/front_matter.js`): one `key: value` per line, or a key followed by its list, one `  - item` per line. Dates are `YYYY-MM-DD`.

```markdown
---
title: Why YoLeo exists
date: 2026-12-01
lede: Printing papers to read them on a tablet felt backwards.
tags:
  - story
---

The post, in Markdown. Its headings start at `##`: the title is the page's `h1`.
```

A release's header holds `version`, `date`, `title` (what the release is: "First public version") and `highlights`; its body, the notes, may be empty.

**Tags.** A post's tags are ids from `TAGS` (`bitacora/tags.js`), the only list of them. A tag that is not there (a typo) fails the build with an `UnknownTagError`, as a header without one of its fields fails it with a `FrontMatterError`. A tag is a link to its page; there is no filtering in the browser.

**Pages.** The build makes them with a small Vite plugin, `bitacora()` (`build/vite_plugin.js`), rather than a script run before Vite: it adds the pages to Vite's multi-page build, serves them under the dev server, and rereads the Markdown when a file changes, so `npm run dev:landing-page` and `npm run build:landing-page` stay the only commands and no generated file is written into the source. It makes:

| Page | Address | Started by |
| --- | --- | --- |
| The index: the posts, then the releases, newest first | `bitacora/` | `startIndexPage` (`pages/index_page.js`) |
| One per post | `bitacora/<slug>/` | `startPostPage` (`pages/post_page.js`) |
| One per tag that a post carries | `bitacora/tags/<id>/` | `startTagPage` (`pages/tag_page.js`) |
| The RSS 2.0 feed of the posts and the releases | `feed.xml` | — |

Each page is an `index.html` and an entry script, `page.js`, that exist only in the plugin: the script loads the fonts and the stylesheet and calls the page's start function with the page's data as JSON (the post, its body already HTML). `marked` renders the Markdown at build time, so the browser gets HTML and no Markdown parser; the pages place it inside a `Webpage.MarkdownContent` with lit's `unsafeHTML`, which is safe here only because the HTML comes from this repository's own files. The feed's links are absolute, from `SITE_URL` in `vite.config.js`.

Each page module exports the page's content (`indexPage`, `postPage`, `tagPage`) beside its start function, which passes that content to `startPage()`. Its story, next to it (Storybook lists `landing_page/bitacora/`, under Webpage › Bitácora), renders the content inside a `Webpage.Page` with data of its own.

The design is the canvas's "The Bitácora" and "Bitácora post" ([#396](https://github.com/AlbertoHdezCerezo/yoleo/issues/396)). Every page puts a `Webpage.SectionNav` beside its content (`withSections`, `pages/parts.js`): a sidebar that stays in view, a menu that stays at the top on phones, marking the part being read.

- **The index** has three parts: Releases (each a `Webpage.ReleaseSummary` with its notes), Posts (`Webpage.PostSummary`) and Tags (each a `Webpage.TagLink` with how many posts carry it), and a line that leads to the feed.
- **A post's page** lists its `##` headings in "On this page". The build gives every heading an id made of its words (`## Two clicks` is `#two-clicks`) and works out the reading time at 200 words a minute (`build/markdown.js`). The page ends with the posts before and after it.
- **A tag's page** lists its posts, then every tag in use.

**On the landing page.** `Webpage.Bitacora` shows the two newest releases beside the three newest posts. `landing.js` imports them from `virtual:bitacora/latest`, a module the plugin writes from the same Markdown.

## The layout

Every page is the same frame around its own content, `Webpage.Page`:

1. **The independence strip** (CP-3), above everything: "Independent project. YoLeo is not made by, endorsed by or affiliated with reMarkable AS."
2. **The header**: YoLeo's name, leading home; Features, About and Bitácora; "Add to your browser", which leads to the store band. Below 768px the sections and the install link move into **`Webpage.SiteMenu`**: a Menu button that opens them in a sheet across the top of the page (a popover: Escape, a click outside, its close button or following a link close it).
3. **The page's own content**, in `<main>`.
4. **The store band** (`#install`): a link to each store in `STORES` (Chrome Web Store, Firefox Add-ons, Edge Add-ons). The band is `bg-band`, dark in either appearance, and its content is drawn in the dark appearance (`data-appearance="dark"`), so the components on it need no colours of their own.
5. **The footer**: what YoLeo is and is not (CP-3 again), that the site keeps no data, and the site's and the legal links.

## Components

The site is built from the `Ui` base components (`src/lib/ui_framework/components/`), as "Build from the components that exist" in [components.md](components.md) says: a link is a `Link`, a button a `Button`, words a `Text`, `Heading` or `Eyebrow`. The layout's parts write their own markup only for layout and landmarks (`header`, `nav`, `main`, `footer`).

The landing page opens with **`Webpage.Hero`** (#392): the headline, in the display size, "Add to your browser" and "See how it works", then **`Webpage.HeroDemo`**, which shows G1 without installing anything. In a browser window showing a small, made-up journal (its masthead, an essay and a sidebar of its papers, everything but the document links muted so the links stand out), the extension's own LinkMark and WidgetCard (`src/app/components/new_download/`, registered by `startPage()` beside `Ui` and `Webpage`) send a document in five steps: find a link, click the mark, check the folder, download, on your reMarkable. The mark rests as a 6px square until the pointer is on its link, as on any web page, and stays grown once the card opens. A rail of the steps sits above the window, each step has a `Webpage.Callout` with a button that moves on, the mark and the card's Download button move on too, and a reMarkable slides in at the end. Nothing plays by itself, and the slide follows `prefers-reduced-motion`. The card is fed as the extension feeds it: the demo calls the page manager `Downloads.Preview`, which `ScriptedCalls` (`src/app/managers/scripted_calls.js`, the same replacement the stories' `calls` parameter uses) makes answer from a script while the demo is on the page, so nothing is fetched or stored and the card can't drift from the product. On phones the rail shows the numbers and the current step's name, and the callout sits under the window.

Long text rendered from Markdown (a Bitácora post, the Impressum and privacy page) goes inside a **`Webpage.MarkdownContent`**. Markdown writes plain elements, so MarkdownContent styles the paragraphs, headings, lists, quotes, links, inline code and figures inside it, and they carry no classes of their own.

Every part of the site is a component in `landing_page/components/`, namespace `Webpage` (`Webpage.Header`, `yo-webpage--header`), written as [components.md](components.md) describes, like the extension's `Layout` components. Its own `WebpageComponentsRegistry` (`scripts/registries.js`) writes `landing_page/components/index.js`, `startPage()` registers it with Stimulus beside `Ui`, each component's story sits next to it (Storybook lists `landing_page/components/`, under Webpage), and the tests are under `test/landing_page/components/`.

## Rules

- **No cookies and no browser storage.** Nothing is written to cookies, `localStorage`, `sessionStorage` or IndexedDB: light and dark follow the browser's setting (`color-scheme` in `yoleo.css`), and nothing else needs remembering.
- **Nothing loaded from other hosts.** Fonts (Literata, Instrument Sans) are bundled from `@fontsource-variable` (`src/app/styles/fonts.css`), scripts and styles are built into `dist/landing_page`, and no page loads analytics, embeds or anything else from another host. Links to other sites (the stores, GitHub) are links only.
- **The independence statement on every page** (CP-3): the strip and the footer come with `Webpage.Page`, so a page can't leave them out.
- To the reader it is always a "download", never an "upload".

## Deploying

The site is hosted on GitHub Pages, at `https://albertohdezcerezo.github.io/yoleo/` until it has a domain of its own. The workflow `.github/workflows/landing_page.yml` publishes it on every push to `main` (and by hand, from the Actions tab):

1. `actions/configure-pages` gives the site's path on its host, `/yoleo`, or nothing on a custom domain.
2. `npm run build:landing-page -- --base <that path>/` builds the site for it, so `pathTo()` and the built assets start at `/yoleo/`.
3. `actions/upload-pages-artifact` and `actions/deploy-pages` publish `dist/landing_page`.

Pages must be enabled once in the repository's settings, under Pages, with **GitHub Actions** as the source. A custom domain later is set there too; the workflow then builds for `/` on its own.
