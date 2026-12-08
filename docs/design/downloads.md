# The download stages

`src/app/downloads/stages/` holds the stages a download goes through: fetch, then parse, then send ([technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) › C4 model, consolidated for level 4 › "Download pipeline as a state machine", "Level 4 · pipeline decisions"). Each is a [pipeline](pipeline.md) stage; the [background worker](workers.md) runs fetch and parse in its fetch lane, three downloads at a time, and send in its send lane, one at a time. The bytes never pass through a stage: the [transfer host](transfer.md#the-transfer-host) holds them, and a stage only sees the `HeldFile` it answers with. They cover [UC8](../requirements/use-cases.md#uc8) and its failures, [SH-1](../requirements/functional-requirements.md#sh-1) (every failure has a reason the user understands) and [SH-2](../requirements/functional-requirements.md#sh-2) (and says whether Try again can help).

```
src/app/downloads/stages/
  fetch_stage.js     FetchStage and FETCH_CONCURRENCY (#150), site access (#297)
  parse_stage.js     ParseStage (#152)
```

Each stage turns the errors of the library it wraps into its own failure reasons, so the UI never sees a library's error. Anything a stage does not expect is left to the pipeline, which fails the job as `INTERNAL` ([pipeline.md](pipeline.md#failures)). A failure's details carry status codes and sizes for the log, never the link, the folder or the name ([SE-5](../requirements/non-functional-requirements.md#se-5)).

## Giving a stage what it uses

The pipeline builds a new instance of each stage for every run, with no arguments. A stage that needs a dependency, such as the transfer host, takes it in its constructor, and offers `using(dependencies)`: a subclass, with the same declarations, whose instances are built with them. That subclass is what goes in the pipeline, where the background worker is wired ([#205](https://github.com/AlbertoHdezCerezo/yoleo/issues/205)):

```js
new Lane({ name: 'fetch', pipeline: new Pipeline({ stages: [FetchStage.using({ transfers, siteAccess }), ParseStage.using({ transfers })] }), concurrency: FETCH_CONCURRENCY, next: 'send' })
```

The transfer host keeps a job's file under the job's id, which the pipeline gives every stage (`run(context, { jobId, … })`).

## Fetch

`FetchStage` has the transfer host fetch the file at the job's link and hold it ([UC8](../requirements/use-cases.md#uc8)), reporting progress as it comes ([DL-12](../requirements/functional-requirements.md#dl-12)). Ticket: [#150](https://github.com/AlbertoHdezCerezo/yoleo/issues/150).

| | |
|---|---|
| Name | `fetch` |
| Label | "Getting the document" |
| Input | `link`, and `sizeLimit`: the configuration's size limit in bytes, or `null` for none ([CO-1](../requirements/functional-requirements.md#co-1)'s default) |
| Output | `{ file }`, the `HeldFile` (`jobId`, `size`, `type`); the bytes stay in the transfer host |
| Dependencies | `transfers`, the `TransferHost`; `siteAccess`, the `SiteAccess`; `isOnline`, `() => navigator.onLine` unless given |
| Lane | fetch, `FETCH_CONCURRENCY` (3) at once ([PE-4](../requirements/non-functional-requirements.md#pe-4)) |

### Site access

YoLeo asks for no website's access at install, only for one site at a time, when the reader acts on a link there ([SE-9](../requirements/non-functional-requirements.md#se-9)), and talks only to the sites the reader downloads from ([SE-6](../requirements/non-functional-requirements.md#se-6)). Without a site's access the browser blocks the fetch, and the Downloader sees a `NetworkError`, the same as a site that is down ([transfer.md](transfer.md#checks-in-the-real-browser), S-A). So before fetching, the stage asks `siteAccess.has(link)`, and without the access it fails at once with `NO_SITE_ACCESS`: no fetch, and no retry on its own, since only the reader can grant it. Ticket: [#297](https://github.com/AlbertoHdezCerezo/yoleo/issues/297).

`SiteAccess` (`src/lib/site_access/`) uses the browser's `permissions` API, from [`extensionApi()`](browser.md), unless another is given (a fake in tests):

| | |
|---|---|
| `originOf(link)` | the pattern the browser grants for the link's site: `https://example.com/*`, for `http:` and `https:` links. It has no port, which Firefox refuses in a pattern, so it covers the site on every port |
| `has(link)` | whether YoLeo may fetch from the link's site (`permissions.contains`). With link marks on ([PR-8](../requirements/functional-requirements.md#pr-8)) every site is granted, so it is true |
| `request(link)` | asks the reader for the site's access (`permissions.request`), and resolves with whether it was granted |

The browser allows `request` only from a page, during the reader's click, so the preview and Download buttons call it, never the background, and before anything else in the handler is awaited: Firefox refuses it once the click's handler has awaited. The manifest declares every website as optional site access (`optional_host_permissions` on Chromium, `optional_permissions` on Firefox's Manifest V2), and grants only the reMarkable hosts at install. Links and origins are never logged ([SE-5](../requirements/non-functional-requirements.md#se-5)).

Only the link's own site is checked. A file served from another site after a redirect needs that site's access too; without it, the fetch still fails as a `NetworkError`, so `SITE_UNREACHABLE`.

### The size it stops at

`FetchStage.maxBytes({ sizeLimit })` is the smaller of the configuration's limit ([DL-14](../requirements/functional-requirements.md#dl-14)) and the cloud's, `WebApi.FILE_SIZE_LIMIT`, 200 MiB ([DL-18](../requirements/functional-requirements.md#dl-18), [PE-3](../requirements/non-functional-requirements.md#pe-3); [PROTOCOL.md](../../src/lib/remarkable_cloud/PROTOCOL.md) › "Size limit"). The Downloader stops reading as soon as the file goes over it, so a file the cloud would refuse is never held whole.

### Progress

The Downloader's progress, `{ done, total }` in bytes, goes to `onProgress` with `fraction` = `done / total`. While the site has not said the file's size (no `Content-Length`), `fraction` is 0 and only `done` is given.

There is no memory reservation: the 400 MB cap ([PE-11](../requirements/non-functional-requirements.md#pe-11)) is parked, and the fetch lane limits how many fetches run at once ([workers.md](workers.md)).

### Failure reasons

| Reason | From | Retryable | Transient |
|---|---|---|---|
| `NO_SITE_ACCESS` | `siteAccess.has(link)` is false: the reader has not granted the site's access. Nothing is fetched; Try again helps once it is granted | yes | no |
| `NO_CONNECTION` | a `NetworkError` while the browser is offline (`isOnline()` is false) | yes | yes |
| `SITE_UNREACHABLE` | a `NetworkError` while online, with the site's access granted: no answer, dropped, idle timeout, 5xx, 408, 429, or a redirect to a site without access | yes | yes |
| `SIGN_IN_NEEDED` | a `SiteRefusedError` with 401 or 403: the site wants the reader signed in | yes | no |
| `NOT_FOUND` | a `SiteRefusedError` with 404 or 410 | no | no |
| `SITE_REFUSED` | any other `SiteRefusedError` | no | no |
| `OVER_SIZE_LIMIT` | a `FileTooLargeError` whose limit is the configuration's, below the cloud's ([DL-14](../requirements/functional-requirements.md#dl-14)): raising it lets the file pass | yes | no |
| `OVER_CLOUD_LIMIT` | a `FileTooLargeError` at the cloud's limit ([DL-18](../requirements/functional-requirements.md#dl-18)) | no | no |

A transient reason is retried by the pipeline on its own, three times, before the job fails ([PE-6](../requirements/non-functional-requirements.md#pe-6); [pipeline.md](pipeline.md#retries)). The details carry the status (`{ status }`) or the sizes (`{ size, limit }`); a network failure has none. Anything else the host throws, such as its `TransferError` for a job that already holds a file (a bug), is left to the pipeline: `INTERNAL`.

What it does not catch: a page returned instead of the file (a sign-in page with status 200). The parse stage reads the bytes and tells.

### Still to come

- **Asking for a site's access**: the preview and Download buttons call `siteAccess.request(link)` at the reader's click (UI), and link marks ([PR-8](../requirements/functional-requirements.md#pr-8)) grant every site at once.
- **The site a redirect lands on** is not checked: a redirect to a site without access stays `SITE_UNREACHABLE`.
- **Pause and cancel**: the fetch is neither pausable nor cancellable yet, so it finishes; continuing a paused fetch where it stopped is [#160](https://github.com/AlbertoHdezCerezo/yoleo/issues/160).
- **The words the UI shows** for each reason, with the internationalisation library.

## Parse

`ParseStage` has the transfer host tell what the held file is from its bytes, with the [`FileParser`](files.md), where the bytes are (`transfers.parse(jobId)`), and refuses anything the reMarkable cannot open ([DL-3](../requirements/functional-requirements.md#dl-3)) or the configuration does not accept ([CO-4](../requirements/functional-requirements.md#co-4)), before anything reaches the cloud. Ticket: [#152](https://github.com/AlbertoHdezCerezo/yoleo/issues/152).

| | |
|---|---|
| Name | `parse` |
| Label | none: it is quick, and the UI keeps the fetch's "Getting the document" |
| Input | `file`, the fetch's `HeldFile`; `acceptedFormats`: the configuration's list (`['pdf']`), or `null` for every format ([CO-1](../requirements/functional-requirements.md#co-1)'s default) |
| Output | `{ format }`: `'pdf'` or `'epub'`, from the bytes, whatever the site's `Content-Type` claimed; the send stage hands it to `transfers.upload`, which sends the file typed by it ([transfer.md](transfer.md#the-transfer-host), [#291](https://github.com/AlbertoHdezCerezo/yoleo/issues/291)) |
| Dependencies | `transfers`, the `TransferHost` |
| Lane | fetch, after the fetch stage |

### Failure reasons

Validated in this order, so a web page is `NOT_A_DOCUMENT`, and a copy-protected book `COPY_PROTECTED`, whatever the configuration accepts.

| Reason | When | Retryable |
|---|---|---|
| `NOT_A_DOCUMENT` | the format is `'html'` or `'empty'`: the site sent a page, often a sign-in page, or nothing ([UC5](../requirements/use-cases.md#uc5)) | yes: after signing in on the site, Try again may work |
| `UNSUPPORTED_FORMAT` | any other format that is not `supported`: a ZIP, an image, a MOBI, `'unknown'`, … ([DL-3](../requirements/functional-requirements.md#dl-3)) | no; it offers support ([SH-3](../requirements/functional-requirements.md#sh-3)) |
| `COPY_PROTECTED` | the file is `copyProtected`: an EPUB locked to a reader app (DRM), which the reMarkable cannot open ([DL-3](../requirements/functional-requirements.md#dl-3), [#181](https://github.com/AlbertoHdezCerezo/yoleo/issues/181), [files.md](files.md#copy-protection)) | no; it offers support, like `UNSUPPORTED_FORMAT` ([SH-3](../requirements/functional-requirements.md#sh-3)) |
| `FORMAT_NOT_ACCEPTED` | a supported format that is not in `acceptedFormats` ([CO-4](../requirements/functional-requirements.md#co-4)) | yes: after changing the configuration |

None is transient. The details carry the format the bytes show and the site's media type, `{ format, type }` (`file.type`, `''` when the site sent none), so the user is told which format it was; never the link ([SE-5](../requirements/non-functional-requirements.md#se-5)). Anything else the host throws, such as its `TransferError` for a job holding no file (a bug), or the parser's `DocumentError` for an EPUB whose ZIP cannot be read, is left to the pipeline: `INTERNAL`. The sizes were validated while fetching.

What it does not catch: a PDF that starts well but is broken. The cloud refuses it in the send stage.

### Still to come

- **The document's details and cover**, read from the file by the parser.
- **The words the UI shows** for each reason, with the internationalisation library.
