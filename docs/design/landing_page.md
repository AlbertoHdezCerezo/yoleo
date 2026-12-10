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
    markdown_content_component.js  Webpage.MarkdownContent: long text rendered from Markdown (Bitácora posts, the legal page), in Literata at a reading width
  lib/
    start_page.js                startPage(content): registers the components, renders a Webpage.Page into the body
    stores.js                    STORES, the three store links (placeholders until release); INSTALL_ID, the band's id
    container.js                 CONTAINER: the width and side gutters every band lines up to
    paths.js                     pathTo(path): a page's address from the site's root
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

Every `index.html` under `landing_page/` is a page, at the address of its folder: `landing_page/index.html` is `/`, `landing_page/bitacora/index.html` will be `/bitacora/`. Adding a page is adding its `index.html` and its entry script; the build finds it. A page's script imports the fonts and the stylesheet and calls `startPage()` with what the page shows:

```js
// landing_page/landing.js
import '../src/app/styles/fonts.js'
import './styles.css'
import { startPage } from './lib/start_page.js'

startPage()
```

The pages are rendered in the browser with lit-html, as the extension's are. Without JavaScript a page shows only its `<noscript>` line, which repeats the independence statement.

Links between pages go through `pathTo()` (`pathTo('bitacora/')`, `pathTo('#features')`), which starts them at the site's root on its host (`import.meta.env.BASE_URL`), so the site can be served from a subfolder.

## The layout

Every page is the same frame around its own content, `Webpage.Page`:

1. **The independence strip** (CP-3), above everything: "Independent project. YoLeo is not made by, endorsed by or affiliated with reMarkable AS."
2. **The header**: YoLeo's name, leading home; Features, About and Bitácora; "Add to your browser", which leads to the store band. Below 768px the sections and the install link move into **`Webpage.SiteMenu`**: a Menu button that opens them in a sheet across the top of the page (a popover: Escape, a click outside, its close button or following a link close it).
3. **The page's own content**, in `<main>`.
4. **The store band** (`#install`): a link to each store in `STORES` (Chrome Web Store, Firefox Add-ons, Edge Add-ons). The band is `bg-band`, dark in either appearance, and its content is drawn in the dark appearance (`data-appearance="dark"`), so the components on it need no colours of their own.
5. **The footer**: what YoLeo is and is not (CP-3 again), that the site keeps no data, and the site's and the legal links.

## Components

The site is built from the `Ui` base components (`src/lib/ui_framework/components/`), as "Build from the components that exist" in [components.md](components.md) says: a link is a `Link`, a button a `Button`, words a `Text`, `Heading` or `Eyebrow`. The layout's parts write their own markup only for layout and landmarks (`header`, `nav`, `main`, `footer`).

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
