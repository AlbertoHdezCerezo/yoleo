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

The scanner runs **inside the reader's page**. The Pages manager injects it into the current tab when the reader clicks YoLeo (`activeTab`), and sends the links it returns to the popup. So:

- it only reads the DOM: no extension API, no network, no storage;
- the background never parses other people's HTML; it receives plain `{ url, format, text }` objects and, like every receiver, validates them before acting.

`DocumentDomScanner` is built from the page's `Document`, not from `window.document`, so it can be tested with any HTML and reused later by link marks ([UC67](../requirements/use-cases.md#uc67)). Each `scan()` reads the page as it is then, because a page can change after it loads.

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

The format the scanner gives is a good guess from the page, not the final word: a `.pdf` link can serve a login page, and a link with no extension can serve a PDF. The download's check stage confirms the format from the file's bytes before anything reaches the reMarkable.
