# The transfer library

`src/lib/transfer/` moves a document's bytes: from the website into memory, and from memory to the reMarkable. It has two halves, neither of which knows about the download pipeline's stages; the fetch and send stages wrap them. Both run in the transfer host, where the bytes stay while a download runs; the background drives it.

```
src/lib/transfer/
  downloader.js          Downloader          website → Blob (#132)
  uploader.js            Uploader            Blob → reMarkable, through the cloud library (#133)
  transfer_host.js       TransferHost        holds each job's Blob; runs the two halves for the background (#149)
  held_file.js           HeldFile            jobId, size, type: a file the host holds (#149)
  partial_download.js    PartialDownload     the bytes of a stopped download and their validators (#160)
  errors.js              TransferError and its kinds
  log_context.js         { area: 'transfer' }, the context of every log of the library
```

It follows the "Level 3 · Transfer host" section (Fetcher: "streaming fetch with an abort signal"; Cloud upload) and the memory budget (O3) of the [technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc), C4 model, consolidated for level 4.

## The Downloader

```js
const downloader = new Downloader({ fetch, logger })
const blob = await downloader.download(link, {
  signal: controller.signal,
  maxBytes: 100 * 1024 * 1024,
  onProgress: ({ done, total }) => { … }   // total is null when the site does not say
})
blob.type   // the site's Content-Type
```

`fetch` is injected, as in the cloud library's `HttpClient`, so tests pass a fake site (`test/support/transfer/fake_site.js`).

What it does:

- Sends a `GET` with `credentials: 'include'`, so a document behind the site's own login is fetched when the browser attaches the site's cookies. What the transfer host's requests carry is in [Checks in the real browser](#checks-in-the-real-browser).
- Reads the body as a stream, chunk by chunk, and calls `onProgress({ done, total })` after each chunk (DL-12). `total` is the `Content-Length`, or `null`. A site that compresses its answer sends the compressed size, so `done` can end up over `total`.
- Stops early when the file is over `maxBytes` (DL-14, DL-18, PE-11): before reading the body when the `Content-Length` is already over it, otherwise as soon as the bytes read pass it. It never holds more than `maxBytes` plus one chunk.
- Stops when `signal` is aborted, and rejects with a `DownloadInterruptedError`: its `reason` is `signal.reason` unchanged, so the caller can tell its own reasons apart (cancel, pause), and its `partial` is a `PartialDownload`, the bytes read so far. Given that `PartialDownload` back (`from`), it continues the file where it stopped ([Continuing after a pause](#continuing-after-a-pause)).
- Joins the chunks into one `Blob` when done and lets them go.

What it does not do: decide what a failure means to the user (the fetch stage turns 401 and 403 into "the site needs you to sign in"), retry, keep what a stopped download fetched (the transfer host does), or keep to the memory budget across fetches.

### An idle timeout, not a total one

If no byte arrives for `idleTimeoutMs` (30 seconds unless given), the download stops with a `NetworkError`. The clock restarts with every chunk, so it covers the wait for the answer and every gap between chunks, but not the whole download: a large file on a slow line can take minutes and is fine, while a site that goes silent is broken.

### How it stops

The caller's `signal` and the idle timeout's are combined with `AbortSignal.any` and passed to `fetch`, which stops the request and errors the body when either aborts; the body is read with `for await`, and leaving that loop by throwing (a file too large) cancels it. One function then decides what the download rejects with: a `DownloadInterruptedError` with the caller's reason, the idle timeout's `NetworkError`, the `TransferError` thrown, or a `NetworkError` for any other failure of the connection. `AbortSignal.any` and iterating a stream need Chrome 124 and Firefox 124 or later.

### Continuing after a pause

[DL-16](../requirements/functional-requirements.md#dl-16), [UC10](../requirements/use-cases.md#uc10); ticket [#160](https://github.com/AlbertoHdezCerezo/yoleo/issues/160). A download stopped by its signal hands back what it had read: `error.partial`, a `PartialDownload` with the bytes (a `Blob`, typed with the site's `Content-Type`) and the first answer's `ETag` and `Last-Modified`. `download(link, { from: partial })` continues it:

```js
try {
  await downloader.download(link, { signal, maxBytes, onProgress })
} catch (error) {
  error instanceof DownloadInterruptedError   // the signal aborted
  error.reason                                 // the signal's reason (a Pause or a Cancel)
  error.partial                                // PartialDownload: bytes, etag, lastModified, size, validator
}
await downloader.download(link, { from: partial, signal, maxBytes, onProgress })   // continues, or starts over
```

- It sends `Range: bytes=<partial.size>-` and `If-Range: <partial.validator>`: the `ETag` when it is a strong one, otherwise `Last-Modified`. With `If-Range`, the site sends only the rest when the file has not changed, and the whole file when it has.
- **206** with a `Content-Range` that starts at `partial.size`: the rest is joined to the bytes kept. Progress counts from `partial.size`, and `total` is the bytes kept plus the rest's `Content-Length`.
- **200**: the site does not allow continuing, or the file changed. The bytes kept are dropped and this answer is the file from the start, as UC10's branch says; no second request.
- **416**, or a **206** that starts elsewhere: the bytes kept are dropped, and the file is asked for again with a plain request.
- **Any other status** fails as a download without `from` does.
- **No validator** (no `ETag` nor `Last-Modified`, or only a weak `ETag`, which a site never matches in `If-Range`), or nothing kept: there is no safe way to check the file is the same, so a plain request fetches it from the start.
- `maxBytes` counts the whole file, the bytes kept included.
- Stopped again, it hands back the bytes kept and those read since, with the validators of the answer that started them.

The transfer host keeps the `PartialDownload` between the pause and the resume (see [The transfer host](#the-transfer-host)). Nothing survives a browser restart, or the background being stopped: the bytes are in memory only, so the download starts again from the beginning ([DL-16](../requirements/functional-requirements.md#dl-16)'s fit criterion).

Not yet checked in the real browser: that a site answers the background's `Range` and `If-Range` as the specs' fake site does. `If-Range` is not a header the browser lets a web page send across sites without asking first; the background fetches with the site's access granted, so it should not have to.

### Logging

Through the injected `Logger`, with the context `{ area: 'transfer' }`: the status and the `Content-Length` when the answer comes, the bytes read and the time taken when it ends, and, at debug level, the progress at most once per tenth of the file (only when its size is known). A failure is a warning, a stop the caller asked for is info, with the bytes read. Continuing, and starting over, are info. The link is never logged: it is the user's (SE-5).

## The Uploader

```js
const uploader = new Uploader({ logger })
const document = await uploader.upload(blob, {
  account,                          // a BaseApi Account, already connected
  folderPath: '/YoLeo/Papers',      // '/' is the top level
  name: 'Attention is all you need',
  onProgress: ({ done, total }) => { … }   // bytes of blob.size, like the Downloader
})
document.id
```

It places the file in the folder of the configuration, under the document's name (DL-10), through the cloud library's `BaseApi` only (`FileSystem#findFolderByPath`, `Folder#createFolder`, `Folder#upload`; see [the cloud library's design](remarkable-cloud.md)), so it works with any API: `WebApi` now, the `FakeApi` in tests. The account comes with each call.

What it does:

- Finds the folder with `findFolderByPath`. When the path has a missing level (the first download to `/YoLeo`, or a folder the reader deleted on the tablet), it looks for the parent path, and so on up until a level is found (the top level always is), then creates the missing levels one by one with `createFolder`, going back down. Only the missing levels are created; the existing ones are kept. The usual case, a folder that is there, costs one lookup.
- Sends the file with `folder.upload(file, { name, onProgress })`, turning the cloud's fraction (0 to 1) into `{ done, total }` bytes of the file's size, so the send stage reports progress as the fetch stage does (DL-12). The last call has `done` equal to `total`.
- Returns the new `Document`.

What it does not do: decide what a failure means to the user, know whether there is an account (`NO_ACCOUNT`, DL-15; the background's `connect` throws `NoAccountError` without one, which the send stage reads, [downloads.md](downloads.md)), or stop once sending has started (the design does not allow it). Those are the send stage's.

### Sending one at a time

Two calls to the same new folder at once would both find it missing and both create it. The Uploader does not guard against that: sending runs one at a time (PE-4), so the folder one download creates is there for the next to find, even before the cloud's listing shows it, as long as both use the same connected account (the file system remembers the folders it created; see [the cloud library's design](remarkable-cloud.md#file-system)). If creating a level fails halfway down, the levels already created stay, and the next try finds them.

### Cloud errors pass through

The cloud library's errors pass through unchanged (`NetworkError`, `AccessLostError`, `FileTooLargeError`, `CloudRejectedError`, `ProtocolError`), each with its own `retryable`; the Uploader adds no kinds of its own. Turning them into the send stage's failure reasons is the send stage's job.

### Logging

Through the injected `Logger`, with the context `{ area: 'transfer' }`: the id of each folder found or created, and, when the document is made, its id, the bytes sent and the time taken. Never the folder path nor the document's name: both are the user's (SE-5).

## Errors

The Downloader throws these; the Uploader passes the cloud library's through instead. Like the cloud library's, each kind sets `retryable`, so automatic retries (PE-6) and Try again (SH-2) only happen when they can work, and messages carry status codes, sizes and durations only, never the link. Each `name` is set on the prototype so it survives minification, and is prefixed `Transfer.` so a log tells it from the cloud library's error of the same kind.

| Error | When | `retryable` |
|---|---|---|
| `NetworkError` | No connection, the connection dropped while reading, the idle timeout, HTTP 5xx, 408 or 429 | yes |
| `SiteRefusedError` | Any other status that is not 2xx (401, 403, 404, …), with `status` | no |
| `FileTooLargeError` | Over `maxBytes`, with `size` (as far as known) and `limit` | no |
| `DownloadInterruptedError` | Not a failure: the caller's signal stopped it, with `reason` (the signal's) and `partial` (the bytes so far). The transfer host keeps the `partial` and rejects with the `reason` | no |

All extend `TransferError`.

## The transfer host

The transfer host is where a job's file lives while a download runs: it fetches the file with the Downloader, keeps the `Blob` under the job's id, tells what it is with [`BaseFile.from`](files.md), sends it with the Uploader, and drops it when the job releases it. Only a `HeldFile` and the kind of file it is (a `BaseFile`), what the stages need to know, leave it. The kind holds the job's `Blob`, which is no copy while the host runs in the background itself; where a parsed file has to cross from the host as plain data, it crosses as its `toObject()` (`{ format, supported }`). `release` drops only the host's reference to the `Blob`, so a caller keeps the file's `format` and `supported`, never the file itself. It follows the [technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc), C4 model, consolidated for level 4: Level 3 · Transfer host (Job runner: "it takes no decisions"), with the revision of #57: with the web API the upload runs where the file is, carrying the browser's login cookie, so there is no token to hand over.

```js
// background
const transfers = new TransferHost({ downloader, uploader, connect: () => cloud.checkConnectivity(), logger })

const file = await transfers.download('attempt-1', link, { maxBytes, signal, onProgress })
file.size; file.type          // a HeldFile: the bytes stay in the host
const parsed = await transfers.parse('attempt-1')   // a PdfFile, an HtmlFile, …
parsed.format; parsed.supported
const documentId = await transfers.upload('attempt-1', { accountId, format: parsed.format, folderPath: '/YoLeo', name: 'Dune', onProgress })
transfers.release('attempt-1')
```

**A page's own host.** `TransferHost.instantiate()` gives a host for a manager that runs in the page and only reads a file (Downloads.Preview, [downloads.md](downloads.md#previewing)): a `Downloader` on the page's `fetch`, which has the extension's host access as the background's does, its logs in memory, and no uploader nor `connect`, as sending stays the background's. It is not the background's host: it holds nothing a download's job holds. Ticket: [#378](https://github.com/AlbertoHdezCerezo/yoleo/issues/378).

| Method | The host | Resolves with |
|---|---|---|
| `download` | fetches `link` with the Downloader, and keeps the `Blob` under `jobId` | a `HeldFile` (`jobId`, `size`, `type`) |
| `parse` | tells what the job's `Blob` is with `BaseFile.from` | the kind of file it is, a `BaseFile` (`format`, `supported`, `blob`) |
| `upload` | asks `connect({ logger })` for the account signed in now, validates that it is the one `accountId` names, and sends the job's `Blob` with the Uploader, typed by `format` | the new document's id |
| `release` | drops the job's `Blob`, or what its stopped download kept | nothing |

`upload` sends the file with the media type of the `format` the parse stage found (`'pdf'` → `application/pdf`, `'epub'` → `application/epub+zip`), not the site's `Content-Type`, which may carry parameters, be missing or be wrong ([#291](https://github.com/AlbertoHdezCerezo/yoleo/issues/291)). It wraps the same bytes in a new `Blob`, with no copy; the held `Blob`, and so `HeldFile#type`, keep the site's type for the parse stage's failure details.

`onProgress` gets the Downloader's or the Uploader's progress (`done`, `total`) unchanged: the caller knows which job it asked for. `download`'s `signal` goes to the Downloader, so an aborted download rejects with `signal.reason` unchanged.

### What a stopped download keeps

When `download`'s signal stops it, the host keeps the Downloader's `PartialDownload` under the job and rejects with `signal.reason`, whatever it is: the bytes never leave the host, and it takes no decision. The caller decides:

```js
await transfers.download('attempt-1', link, { signal, maxBytes, onProgress })   // rejects with the Pause: the bytes so far are kept
await transfers.download('attempt-1', link, { resume: true, signal, maxBytes, onProgress })   // continues from them
transfers.release('attempt-1')   // or drops them: a cancel
```

- `download(jobId, link, { resume: true })` continues from the kept `PartialDownload` ([Continuing after a pause](#continuing-after-a-pause)), or fetches from the start when none is kept: after a restart, or a `release`.
- `download` without `resume` drops what was kept and fetches from the start.
- `release` drops what was kept, as it drops a whole file. The fetch stage releases on a `Cancel` and keeps on a `Pause` ([downloads.md](downloads.md#fetch)).
- A failure (not a stop) keeps nothing.

While it runs in the background, a paused download's bytes go when Chrome stops the background ([Where it runs](#where-it-runs)), as a waiting job's file does; resuming then fetches the file from the start. In the offscreen document (#263), a job holding a `PartialDownload` will count as a job held, so the document is not closed while one is kept.

The host takes no decisions: it never picks a folder or a name, never retries and never reads storage. A `download` for a job that already has a file or is downloading one, or a `parse`, `upload` or `release` for a job holding none, is a `TransferError`: a bug in the caller. The Downloader's and the cloud library's errors, and `connect`'s, pass through unchanged. The host keeps no account: it asks `connect` before every upload.

With the web API, YoLeo acts as whoever is signed in to app.remarkable.com in the browser, so the file could go to another account than the one YoLeo is connected to ([#140](https://github.com/AlbertoHdezCerezo/yoleo/issues/140)), even after the right one was connected: the user may sign in to another account later. So before every upload, two things are validated, and nothing is sent when either fails:

- **The browser is still on the account:** that is `connect`'s job, as it is the one that keeps a connection. The background's, `RemarkableCloudConnection#checkConnectivity` ([background.md](background.md#cloud-the-remarkablecloudconnection)), checks YoLeo's account with `Account#checkConnectivity`, which reads the signed-in user again (and the library's generation and one folder, three small reads, while sends run one at a time), and records a lost access on YoLeo's account ([PA-5](../requirements/functional-requirements.md#pa-5)). Another account throws the API's own `AccessLostError` with `reason: 'another-account'` (`WebApi.AccessLostError`); a signed-out browser, `'signed-out'`.
- **The account is the one the job is for:** `upload` takes the `accountId` it expects and compares it with the `id` of the `Account` that `connect` gave. The host throws `BaseApi.AccessLostError` with `reason: 'another-account'` itself, the one cloud error it makes, since no API call failed.

Neither id is logged ([SE-5](../requirements/non-functional-requirements.md#se-5)). Ticket: [#153](https://github.com/AlbertoHdezCerezo/yoleo/issues/153).

### Where it runs

In the background, in Chrome and Firefox alike, for now (Alberto, 7 Dec 2026). `startBackground` builds it once for the worker's stages, connecting through the background's one cloud connection ([background.md](background.md#the-worker-and-what-it-shares), [#326](https://github.com/AlbertoHdezCerezo/yoleo/issues/326)). A page that only reads a file makes a host of its own (`TransferHost.instantiate()`, above). The technical design puts it in an offscreen document in Chrome, because Chrome stops the background after 30 seconds with no extension activity, and a held file goes with it. The first version keeps it in the background to get a pipeline working without a second context:

- A running download or upload keeps the background awake only through extension calls: the background must broadcast its progress to the pages (an `EventBroadcaster#publish`, which calls `runtime.sendMessage`) at least once every 30 seconds while it runs. Reading the response or sending the file does not count.
- A job waiting with its file held and no extension activity for 30 seconds (in a lane, or on a slow cloud) can lose its file when Chrome stops the background, as can any job when Chrome stops it for an update or memory. That job is taken up as interrupted and starts again from its first lane (#206).

Moving the host to an offscreen document, so the file outlives the background, is [#263](https://github.com/AlbertoHdezCerezo/yoleo/issues/263); a working version is on the branch `feat/transfer-host-offscreen`.

### Never logged

Logs carry job ids, sizes, kinds and status codes. The link, the folder path and the name are used, never logged ([SE-5](../requirements/non-functional-requirements.md#se-5)).

### Checks in the real browser

Two spikes of the design, checked with the built extension. There is no separate test account: a check that writes to the cloud runs on the owner's account, writing only inside `/YoLeo-test` and only on items it created ([PROTOCOL.md › Test account](../../src/lib/remarkable_cloud/PROTOCOL.md#test-account)).

- **S-A, site access:** checked in Chromium 159 (Chrome for Testing), with a PDF on a site that sends no CORS headers.
  - (a) With the site's access granted, the whole file arrives (13,264 bytes), from the background's `TransferHost` as from an extension document. Its `type` was `application/pdf; qs=0.001` (see below).
  - (b) Without it (checked from an extension document), Chrome blocks the response as a CORS failure and `fetch` rejects with `TypeError: Failed to fetch`, which the Downloader reports as a `NetworkError`, exactly as when offline. The fetch stage must not retry that on its own: it cannot tell a missing site access from a dropped connection. So it asks for the site's access before fetching, and without it fails at once with its own reason, `NO_SITE_ACCESS` ([downloads.md](downloads.md#site-access), [#297](https://github.com/AlbertoHdezCerezo/yoleo/issues/297)).
- **S-D, the cookie:** passes. Checked on 7 Dec 2026 in the owner's Chrome, from the background's console, with a check build that builds a `TransferHost` there: from the background, with the browser's login cookie, `WebApi.connect` found the signed-in account, the host listed the folders, created a folder inside `/YoLeo-test`, and uploaded a 1 MB PDF into `/YoLeo-test`, answering with the new document's id. It is checked by hand: Google's sign-in, which reMarkable's login offers, refuses Chrome for Testing and any browser Playwright drives, and branded Chrome no longer loads an unpacked extension from the command line (as the [recorder](remarkable-cloud.md#the-recorder) found).

Two problems the checks found on the way, for the stages and the Uploader to solve:

- **A site's media type is not always the file's.** The w3.org PDF came as `application/pdf; qs=0.001`, and the web API's `Folder#upload` accepts only an exact `application/pdf` or `application/epub+zip`, so it refused a valid PDF (`BaseApi.ArgumentError`) before sending anything. A site may also send no type, or a wrong one. The file must reach the upload with the type its bytes show: the parse stage tells the format from the bytes ([files.md](files.md)); fixed by [#291](https://github.com/AlbertoHdezCerezo/yoleo/issues/291): `TransferHost#upload` sends the file with that format's type.
- **A folder just created cannot be uploaded into at once.** The Uploader creates a missing folder, then `Folder#upload` validates that the folder is still in the cloud by listing the folders, and the listing did not show the new folder yet: `BaseApi.ArgumentError`, "no longer in the cloud". Minutes later it still did not, so each try created another folder of the same name, since finding a folder by its path reads the same listing. The cloud's reads lag behind its writes, by minutes when no client listens to the account's events (as the [recorder](remarkable-cloud.md#the-recorder) found, step 4). Uploading into a folder already listed worked. Fixed by [#292](https://github.com/AlbertoHdezCerezo/yoleo/issues/292): the web API's file system remembers the folders it created until the listing shows them ([Folders just created](remarkable-cloud.md#file-system)).

## Still to come

- **Dropping what a job holds when it ends** failed, or cancelled while paused (the fetch stage does not run then): the background's wiring (#205).
- **The memory budget** of 400 MB across fetches ([PE-11](../requirements/non-functional-requirements.md#pe-11)): parked; the background worker controls how many fetches run at once, not the memory they hold ([workers.md](workers.md#later)).
- **Interrupted jobs** (#206): a job whose file was lost when the background stopped starts again from its first lane.
- **The offscreen document** in Chrome ([#263](https://github.com/AlbertoHdezCerezo/yoleo/issues/263)), so a held file outlives the background.
