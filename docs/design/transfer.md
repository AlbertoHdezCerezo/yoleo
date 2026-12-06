# The transfer library

`src/lib/transfer/` moves a document's bytes: from the website into memory, and from memory to the reMarkable. It has two halves, neither of which knows about the download pipeline's stages; the fetch and send stages wrap them.

```
src/lib/transfer/
  downloader.js   Downloader   website → Blob (#132)
  uploader.js     Uploader     Blob → reMarkable, through the cloud library (#133)
  errors.js       TransferError and its kinds
  log_context.js  { area: 'transfer' }, the context of every log of both halves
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

- Sends a `GET` with `credentials: 'include'`, so a document behind the site's own login is fetched when the browser attaches the site's cookies. Whether it does from the transfer host is spike S-D, checked in the transfer-host ticket.
- Reads the body as a stream, chunk by chunk, and calls `onProgress({ done, total })` after each chunk (DL-12). `total` is the `Content-Length`, or `null`. A site that compresses its answer sends the compressed size, so `done` can end up over `total`.
- Stops early when the file is over `maxBytes` (DL-14, DL-18, PE-11): before reading the body when the `Content-Length` is already over it, otherwise as soon as the bytes read pass it. It never holds more than `maxBytes` plus one chunk.
- Stops when `signal` is aborted, and rejects with `signal.reason` unchanged, so the caller can tell its own reasons apart (cancel, pause).
- Joins the chunks into one `Blob` when done and lets them go.

What it does not do: decide what a failure means to the user (the fetch stage turns 401 and 403 into "the site needs you to sign in"), retry, continue a paused fetch, or keep to the memory budget across fetches.

### An idle timeout, not a total one

If no byte arrives for `idleTimeoutMs` (30 seconds unless given), the download stops with a `NetworkError`. The clock restarts with every chunk, so it covers the wait for the answer and every gap between chunks, but not the whole download: a large file on a slow line can take minutes and is fine, while a site that goes silent is broken.

### How it stops

The caller's `signal` and the idle timeout's are combined with `AbortSignal.any` and passed to `fetch`, which stops the request and errors the body when either aborts; the body is read with `for await`, and leaving that loop by throwing (a file too large) cancels it. One function then decides what the download rejects with: the caller's reason, the idle timeout's `NetworkError`, the `TransferError` thrown, or a `NetworkError` for any other failure of the connection. `AbortSignal.any` and iterating a stream need Chrome 124 and Firefox 124 or later.

### Logging

Through the injected `Logger`, with the context `{ area: 'transfer' }`: the status and the `Content-Length` when the answer comes, the bytes read and the time taken when it ends, and, at debug level, the progress at most once per tenth of the file (only when its size is known). A failure is a warning, a stop the caller asked for is info. The link is never logged: it is the user's (SE-5).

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

What it does not do: decide what a failure means to the user, know whether there is an account (`NO_ACCOUNT`, DL-15), or stop once sending has started (the design does not allow it). Those are the send stage's.

### Sending one at a time

Two calls to the same new folder at once would both find it missing and both create it. The Uploader does not guard against that: sending runs one at a time (PE-4), so the folder one download creates is there for the next to find. If creating a level fails halfway down, the levels already created stay, and the next try finds them.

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

All extend `TransferError`.

## Still to come

- **Continuing after a pause** with a `Range` request, starting where the paused fetch stopped: with pause and resume (#160).
- **The memory budget** of 400 MB across fetches ([PE-11](../requirements/non-functional-requirements.md#pe-11)): parked; the background worker controls how many fetches run at once, not the memory they hold ([workers.md](workers.md#later)).
- **Where it runs**: the transfer host, whose ticket also checks spike S-D.
- **The send stage**: wraps the Uploader and turns the cloud's errors into its failure reasons.
