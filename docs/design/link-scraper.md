# Link scraper

`src/lib/link_scraper/` finds the documents linked from a web page, so clicking YoLeo lists them and the reader picks one instead of copying links ([DL-1](../requirements/functional-requirements.md#dl-1), [UC5](../requirements/use-cases.md#uc5)). It implements the "link finder" page script of the [technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) (C4 model, consolidated for level 4 › Level 2 · Containers).

```js
import { DocumentDomScanner, DocumentLink } from './lib/link_scraper/index.js'

const links = new DocumentDomScanner(document).scan()
links[0].url        // 'https://example.com/papers/attention.pdf'
links[0].format     // 'pdf'
links[0].text       // 'Attention is all you need'
links[0].toObject() // { url, format, text }, to send in a message

DocumentLink.fromObject(object) // the same link, on the other side
```

## Where it runs

The scanner reads a `Document` and nothing else: no extension API, no network, no storage. So it runs wherever there is a page to read:

- **New download** runs it on a copy of the reader's page, parsed inside YoLeo's page when the reader opens YoLeo there (`activeTab`, below);
- **link marks** will run it inside the reader's page itself, in a content script.

The background never parses other people's HTML.

`DocumentDomScanner` is built from the page's `Document`, not from `window.document`, so it can be tested with any HTML and reused later by link marks ([UC67](../requirements/use-cases.md#uc67)). Each `scan()` reads the page as it is then, because a page can change after it loads.

### How New download reads the reader's page

`Pages.Scan` ([managers.md](managers.md#the-pages-manager)) runs in YoLeo's page (the popup, the side panel or the Manager) and reads the reader's tab in three steps:

1. It finds the tab (`Tab`, `src/lib/browser/tab.js`).
2. `Tab#page()` runs a small function in the tab's top frame with `scripting.executeScript({ func })`. The function gives back the page's markup (`document.documentElement.outerHTML`), its address, its base URL and its media type. A `func` is sent as its source text, so it can name nothing outside itself; that is why it only copies, and the scanner does not run there.
3. `Page.fromSnapshot` (`src/lib/browser/page.js`) parses the markup with `DOMParser` inside YoLeo's page. The copy is inert: no script in it runs and nothing in it loads. A `<base>` with the page's base URL makes relative links resolve against the reader's page, not YoLeo's. `Page#links()` then runs `DocumentDomScanner` on the copy.

A copy has the address of the page that parsed it, and is always HTML. So the scanner takes the page's own `url` and `contentType` (`new DocumentDomScanner(copy, { url, contentType })`) to list a tab that is itself a PDF or an EPUB. Without them it reads the document's own, as a script inside the page does.

The whole page is copied into YoLeo's page, held only while it is open, and never kept or logged ([SE-5](../requirements/non-functional-requirements.md#se-5)). When the browser refuses to run in the tab (the store, a viewer), or the function gives nothing back, the page is unreadable.

The access comes from the reader's click: the manifest asks for `activeTab` and `scripting`, and for no site at install ([SE-9](../requirements/non-functional-requirements.md#se-9)). `activeTab` lets YoLeo read the tab the reader opened the popup in, until that tab moves to another site.

## What counts as a document link

YoLeo only offers formats the reMarkable opens, PDF and EPUB ([DL-3](../requirements/functional-requirements.md#dl-3)). For each `<a href>`, in page order:

1. **The URL** is resolved against `document.baseURI`, so relative links and `<base href>` work, and its hash is dropped. Only `http:` and `https:` are kept: YoLeo cannot fetch `javascript:`, `mailto:`, `data:` or `blob:` links. Plain HTTP is kept: the preview warns about it, it does not block it (UC5).
2. **The format** comes from, in order:
   - the path's extension, ignoring case, the query and the hash: `.pdf`, `.epub`;
   - the link's `type` attribute: `application/pdf`, `application/epub+zip`;
   - the extension of the `download` attribute's file name.

   A link with none of these is not a document link. Links with no extension that a site is known to serve as documents (`arxiv.org/pdf/<id>`) wait for site-specific rules, in a later ticket.
3. **Each URL once**: the same URL, once its hash is dropped, is listed with the text of its first link.

**The page itself** comes first when the tab shows a PDF or an EPUB: its `document.contentType` is a document's, or its URL has a document's extension. Its text is the page's title, else its file name.

**The text** is the link's text with whitespace collapsed; for a link with none (an icon link), its `aria-label`, else its `title`, else the file name from its URL. It is only what the list shows: naming the document ([DL-4](../requirements/functional-requirements.md#dl-4)) is the download's job.

## A guess, confirmed later

The format the scanner gives is a good guess from the page, not the final word: a `.pdf` link can serve a login page, and a link with no extension can serve a PDF. The download's parse stage confirms the format from the file's bytes before anything reaches the reMarkable.
