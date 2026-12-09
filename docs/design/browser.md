# The browser's extension APIs

`src/lib/browser/` gives the libraries the browser's extension APIs (`runtime`, `permissions`, `storage`, …) for the browser a build is for. Ticket: [#297](https://github.com/AlbertoHdezCerezo/yoleo/issues/297).

```
src/lib/browser/
  extension_api.js   extensionApi(browser)
  tab.js             Tab
  page.js            Page
  errors.js          UnsupportedBrowserError, PageUnreadableError
```

## One case per browser

Chromium and Firefox name the APIs differently, and not every name answers with promises: `chrome` does under Manifest V3, which the Chromium build uses, but Firefox's build is Manifest V2, where `chrome` takes callbacks and only `browser` answers with promises. So `extensionApi()` does not guess from whichever global exists: it switches on the browser the build is for, one case per browser, as the manifest has its keys for each (`chromium:`, `firefox:`).

| Build target | API |
|---|---|
| `chrome`, `chromium`, `edge`, `chromium-based` | `globalThis.chrome` |
| `firefox`, `gecko-based` | `globalThis.browser` |
| anything else, or none | `UnsupportedBrowserError` |

The target comes from Extension.js, which builds once per browser and writes its name where `process.env.EXTENSION_PUBLIC_BROWSER` is read: `extensionApi()` becomes `extensionApi('chromium')` in `npm run build` and `extensionApi('firefox')` in `npm run build:firefox`. Supporting another browser means adding its case, next to its keys in the manifest.

## Using it

A library takes the API it uses as a dependency and falls back on the browser's, so the extension builds it with nothing and tests give a fake:

```js
new SiteAccess()                                        // in the extension
new SiteAccess({ permissions: new FakePermissions() })  // in tests
```

Jest and Storybook are no build, so they name no browser: there `extensionApi()` throws `UnsupportedBrowserError`, and specs and stories give their fakes instead (`test/support/browser/`).

## Tabs and pages

`Tab` is a browser tab as YoLeo sees it (its id, the tab it was opened from, the address of its page), and `Page` the inert copy of the page it shows, whose `links()` runs the link scraper on it. They model the browser, not YoLeo, so they live here, and know nothing of YoLeo's pages: which tab to read (the active one, or the Manager's opener) is `Pages.Scan`'s choice ([managers.md](managers.md#the-pages-manager)), and so is `NoPageError`. `Tab#page()` raises `PageUnreadableError` when the browser does not let it run in the tab. How the copy is made is in [link-scraper.md](link-scraper.md#how-new-download-reads-the-readers-page).
