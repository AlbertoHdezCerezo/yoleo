# The download stages

`src/app/downloads/stages/` holds the stages a download goes through: fetch, then parse, then send ([technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) › C4 model, consolidated for level 4 › "Download pipeline as a state machine", "Level 4 · pipeline decisions"). Each is a [pipeline](pipeline.md) stage; the [background worker](workers.md) runs fetch and parse in its fetch lane, three downloads at a time, and send in its send lane, one at a time. The bytes never pass through a stage: the [transfer host](transfer.md#the-transfer-host) holds them, and a stage only sees the `HeldFile` it answers with. They cover [UC8](../requirements/use-cases.md#uc8) and its failures, [SH-1](../requirements/functional-requirements.md#sh-1) (every failure has a reason the user understands) and [SH-2](../requirements/functional-requirements.md#sh-2) (and says whether Try again can help).

Before a download starts, its preview reads the file once with the same limits and formats, and says what would be sent ([Previewing](#previewing)).

```
src/app/downloads/stages/
  fetch_stage.js     FetchStage and FETCH_CONCURRENCY (#150), site access (#297)
  parse_stage.js     ParseStage (#152)
  send_stage.js      SendStage and SEND_CONCURRENCY (#153)
```

Each stage turns the errors of the library it wraps into its own failure reasons, so the UI never sees a library's error. Anything a stage does not expect is left to the pipeline, which fails the job as `INTERNAL` ([pipeline.md](pipeline.md#failures)). A failure's details carry status codes, sizes and error kinds for the log, never the link, the folder or the name ([SE-5](../requirements/non-functional-requirements.md#se-5)).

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

### Pause and cancel

The fetch is `pausable()` and `cancellable()` ([DL-16](../requirements/functional-requirements.md#dl-16), [DL-17](../requirements/functional-requirements.md#dl-17); [#160](https://github.com/AlbertoHdezCerezo/yoleo/issues/160)). It passes the stage's `signal` to `transfers.download`; when the signal aborts, the host stops, keeps the bytes fetched so far, and rejects with the signal's reason, which the stage rejects with in turn ([pipeline.md](pipeline.md#pause-resume-and-cancel)):

- **Pause**: the bytes stay in the host. When the job resumes, the stage runs with `resuming: true` and asks the host to continue (`resume: true`): the rest is fetched with a `Range` request, or the whole file again when the site does not allow it or the file changed ([transfer.md](transfer.md#continuing-after-a-pause)). Progress picks up from the bytes kept.
- **Cancel**: the stage has the host drop what it fetched (`transfers.release(jobId)`), and nothing more is fetched.

A job paused before the fetch started, or while waiting to retry it, runs the fetch from the start (`resuming: false`). After a browser restart the bytes are gone, and resuming fetches the file from the start.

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
- **The words the UI shows** for each reason, with the internationalisation library.

## Parse

`ParseStage` has the transfer host tell what the held file is from its bytes, with [`BaseFile.from`](files.md), where the bytes are (`transfers.parse(jobId)`), and refuses anything the reMarkable cannot open ([DL-3](../requirements/functional-requirements.md#dl-3)) or the configuration does not accept ([CO-4](../requirements/functional-requirements.md#co-4)), before anything reaches the cloud. Ticket: [#152](https://github.com/AlbertoHdezCerezo/yoleo/issues/152).

| | |
|---|---|
| Name | `parse` |
| Label | none: it is quick, and the UI keeps the fetch's "Getting the document" |
| Input | `file`, the fetch's `HeldFile`; `acceptedFormats`: the configuration's list (`['pdf']`), or `null` for every format ([CO-1](../requirements/functional-requirements.md#co-1)'s default) |
| Output | `{ format }`: `'pdf'` or `'epub'`, from the bytes, whatever the site's `Content-Type` claimed; the send stage hands it to `transfers.upload`, which sends the file typed by it ([transfer.md](transfer.md#the-transfer-host), [#291](https://github.com/AlbertoHdezCerezo/yoleo/issues/291)) |
| Dependencies | `transfers`, the `TransferHost` |
| Lane | fetch, after the fetch stage |

### Failure reasons

Validated in this order, so a web page is `NOT_A_DOCUMENT` whatever the configuration accepts.

| Reason | When | Retryable |
|---|---|---|
| `NOT_A_DOCUMENT` | the format is `'html'` or `'empty'`: the site sent a page, often a sign-in page, or nothing ([UC5](../requirements/use-cases.md#uc5)) | yes: after signing in on the site, Try again may work |
| `UNSUPPORTED_FORMAT` | any other format that is not `supported`: a ZIP, an image, a MOBI, `'unknown'`, … ([DL-3](../requirements/functional-requirements.md#dl-3)) | no; it is the one failure that offers support ([SH-3](../requirements/functional-requirements.md#sh-3)) |
| `FORMAT_NOT_ACCEPTED` | a supported format that is not in `acceptedFormats` ([CO-4](../requirements/functional-requirements.md#co-4)) | yes: after changing the configuration |

None is transient. The details carry the format the bytes show and the site's media type, `{ format, type }` (`file.type`, `''` when the site sent none), so the user is told which format it was; never the link ([SE-5](../requirements/non-functional-requirements.md#se-5)). Anything else the host throws, such as its `TransferError` for a job holding no file (a bug), is left to the pipeline: `INTERNAL`. The sizes were validated while fetching.

What it does not catch: a PDF that starts well but is broken. The cloud refuses it in the send stage.

### Still to come

- **The document's details and cover**, read from the file by its kind ([files.md](files.md)).
- **The words the UI shows** for each reason, with the internationalisation library.

## Send

`SendStage` has the transfer host place the held file on the reMarkable, in the chosen folder under the chosen name ([DL-10](../requirements/functional-requirements.md#dl-10)), with the [Uploader](transfer.md#the-uploader) (`transfers.upload(jobId, { accountId, format, folderPath, name, onProgress })`), and turns every way that can fail into a reason the user understands. Ticket: [#153](https://github.com/AlbertoHdezCerezo/yoleo/issues/153).

| | |
|---|---|
| Name | `send` |
| Label | "Sending to your reMarkable" |
| Input | `accountId`: the connected account's id, or `null` when none is; `format`, from the parse stage; `folderPath` and `name`, from the download's attempt. `file`, the fetch's `HeldFile`, is in the context too, but the host finds the bytes by the job's id |
| Output | `{ documentId }`, the new document's id |
| Dependencies | `transfers`, the `TransferHost`; `isOnline`, `() => navigator.onLine` unless given |
| Lane | send, `SEND_CONCURRENCY` (1): documents are placed one at a time ([PE-4](../requirements/non-functional-requirements.md#pe-4)) |

With no `accountId`, the stage fails with `NO_ACCOUNT` before reaching the cloud; the download is kept as failed, to be tried again after connecting ([DL-15](../requirements/functional-requirements.md#dl-15)). The Uploader's progress, `{ done, total }` in bytes, goes to `onProgress` with `fraction` = `done / total`, as for the fetch ([DL-12](../requirements/functional-requirements.md#dl-12)).

### The account check

With the web API, YoLeo acts as whoever is signed in to app.remarkable.com in the browser, not as the account it connected ([#140](https://github.com/AlbertoHdezCerezo/yoleo/issues/140)), and the user may sign in to another one at any time. So the stage passes the connected account's id, and before every upload, before sending anything, the transfer host asks the background's connection for YoLeo's account, checked then (`RemarkableCloudConnection#checkConnectivity`, which reads the signed-in user again with `Account#checkConnectivity`), and compares it with that id ([transfer.md](transfer.md#the-transfer-host)). When the browser is on another account, an `AccessLostError` with `reason: 'another-account'` is thrown, and YoLeo's account records the lost access ([PA-5](../requirements/functional-requirements.md#pa-5)). The stage fails with `OTHER_ACCOUNT`: the user signs in with the right account, connects YoLeo again ([PA-6](../requirements/functional-requirements.md#pa-6)), then tries again.

### Pause and cancel

The stage declares neither: once sending starts, it can be neither paused nor cancelled, retries included ([DL-16](../requirements/functional-requirements.md#dl-16), [DL-17](../requirements/functional-requirements.md#dl-17); [technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) › "Download pipeline as a state machine"). The background worker refuses the interruption straight away ([workers.md](workers.md#pausing-resuming-and-cancelling)).

### Failure reasons

| Reason | From | Retryable | Transient |
|---|---|---|---|
| `NO_ACCOUNT` | no `accountId`, or no YoLeo account connected when the host connects (`NoAccountError`, [DL-15](../requirements/functional-requirements.md#dl-15)) | yes, after connecting | no |
| `NO_CONNECTION` | a `NetworkError` while the browser is offline | yes | yes |
| `CLOUD_UNREACHABLE` | a `NetworkError` while online: no answer, timeout, 5xx ([F1](../requirements/use-cases.md#f1)) | yes | yes |
| `ACCESS_LOST` | an `AccessLostError`, `reason: 'signed-out'` ([F3](../requirements/use-cases.md#f3), [PA-5](../requirements/functional-requirements.md#pa-5)) | yes, after signing in | no |
| `OTHER_ACCOUNT` | an `AccessLostError`, `reason: 'another-account'` | yes, after signing in with the right account | no |
| `OVER_CLOUD_LIMIT` | a `FileTooLargeError` (the fetch should have stopped it) | no | no |
| `CLOUD_REFUSED` | a `CloudRejectedError` | no | no |
| `CLOUD_CHANGED` | a `ProtocolError`: an answer YoLeo no longer understands ([SH-8](../requirements/functional-requirements.md#sh-8), [F4](../requirements/use-cases.md#f4)); YoLeo's own error, with support ([SH-3](../requirements/functional-requirements.md#sh-3)) | no | no |

The errors are the cloud library's kinds (`BaseApi.NetworkError`, …), whichever API threw them. The details carry the error's kind (`{ kind: 'WebApi.NetworkError' }`; `'BaseApi.AccessLostError'` when the transfer host found it kept another account than the one expected) and, for a lost access, its `reason`; never the folder path, the name, or anything from the cloud's signed addresses ([SE-5](../requirements/non-functional-requirements.md#se-5)). Lost access is never taken for an outage ([F3](../requirements/use-cases.md#f3)): only a `NetworkError` is transient, and retried on its own ([PE-6](../requirements/non-functional-requirements.md#pe-6)). Anything else, such as the host's `TransferError` for a job holding no file or the cloud library's `ArgumentError` (bugs), is left to the pipeline: `INTERNAL`.

Telling the account manager that access was lost, so YoLeo stops using the account (PA-5), is the background worker's and the account manager's job, from the job's outcome.

### Still to come

- **Releasing the file** from the transfer host once the job ends: the background worker does it ([#205](https://github.com/AlbertoHdezCerezo/yoleo/issues/205)).
- **A duplicate name** in the folder: the cloud allows it; [DL-6](../requirements/functional-requirements.md#dl-6) warns earlier.
- **The words the UI shows** for each reason, with the internationalisation library.

## Previewing

Before sending, YoLeo reads the file behind a link and says what will be sent and where ([UC5](../requirements/use-cases.md#uc5), [DL-5](../requirements/functional-requirements.md#dl-5)): its format and size, the name and folder a download of it would have, and the checks the view shows. It is a manager that runs in the page ([managers.md](managers.md#managers-that-run-in-the-page)), not a stage: nothing is kept, no job is created, and the worker is not involved, so the popup closing mid-preview is harmless. Tickets: [#330](https://github.com/AlbertoHdezCerezo/yoleo/issues/330), [#378](https://github.com/AlbertoHdezCerezo/yoleo/issues/378) (it moved to the page).

```
src/app/managers/downloads/preview_manager.js  Downloads.Preview
src/app/downloads/preview.js                   Preview, and its PreviewCheck
```

```js
try {
  const preview = await Managers.Downloads.Preview.call(link)
  preview.toObject().checks   // [{ kind: 'overSizeLimit', size, limit, site }, { kind: 'sentBefore', sentAt, folderPath }]
} catch (error) {
  // NoAccountError (DL-15): set YoLeo up first
}
```

The link is one New download found on the reader's page, a web address. The page asks for the site's access at the reader's click, before calling it ([SE-9](../requirements/non-functional-requirements.md#se-9); [Site access](#site-access)): a page's `fetch` has the same host access as the background's.

### What `Downloads.Preview` does

`Downloads.Preview.call(link, { transfers })`, `transfers` being the page's own transfer host unless a spec gives one: `TransferHost.instantiate()`, a `Downloader` on the page's `fetch`, its logs in memory, and no uploader ([transfer.md](transfer.md#the-transfer-host)), as `RemarkableCloudConnection.instantiate()` gives a page its cloud connection.

1. `Account.connected()`: with none, it throws the `NoAccountError`, and nothing is fetched ([DL-15](../requirements/functional-requirements.md#dl-15)).
2. `Preview.read(link, { transfers })` finds the configuration in use (`DownloadConfiguration.forLink(link)`) and the last time the link reached the reMarkable (`Download.sentBefore(link)`, [models.md](models.md#download)), then reads the file through the transfer host under an id of its own, `preview-<uuid>`, never an attempt's: `download`, with `maxBytes` the cloud's limit (`FetchStage.maxBytes({ sizeLimit: null })`), so the size is known even over the configuration's; then `parse`; then `release`, whatever `parse` did. A fetch that fails holds nothing, so there is nothing to release.
3. It returns the `Preview`; the view shows `preview.toObject()`. A preview that finds a blocking check is still a `Preview`: the view decides what to show.

The bytes are dropped once read: starting the download fetches the file again. Anything else the host throws (its `TransferError`, a bug) is thrown, the file released first.

### The record

| Field | |
|---|---|
| `url`, `site` | The link, and its host. |
| `format` | What the bytes show (`'pdf'`, `'html'`, `'docx'`, …); `null` when the file could not be fetched. |
| `title`, `fileName`, `author`, `pages` | `null` until the file's kind reads them ([#182](https://github.com/AlbertoHdezCerezo/yoleo/issues/182)); the transfer host does not keep the file name the site's answer gives yet. |
| `size` | In bytes: the file's, or, over the cloud's limit, as far as the site said; `null` when it could not be fetched. |
| `name` | `Download.nameFor(link)` ([DL-4](../requirements/functional-requirements.md#dl-4)). |
| `folderPath` | The configuration's folder. |
| `checks` | In the view's order: the four that block sending first, then the warnings. |

### The checks

The limits and the formats are the fetch and parse stages' own: the configuration's limit is the one `FetchStage.maxBytes` stops at, the cloud's is `WebApi.FILE_SIZE_LIMIT`, and a page or nothing is the parse stage's `NOT_DOCUMENT_FORMATS`.

| Check | When | Blocks the form ([#334](https://github.com/AlbertoHdezCerezo/yoleo/issues/334)) |
|---|---|---|
| `unreadable { status }` | The site answered with an error (`SiteRefusedError`, its status), or did not answer while the browser is online (`NetworkError`, `status: null`), which is also what a site without YoLeo's access gives | yes |
| `offline { site }` | A `NetworkError` while the browser is offline (`navigator.onLine`) | yes |
| `webPage` | The bytes are a page, `'html'`, or nothing, `'empty'` | yes |
| `unsupportedFormat { format }` | Any other format YoLeo cannot send ([DL-3](../requirements/functional-requirements.md#dl-3)) | yes |
| `overSizeLimit { size, limit, site }` | Over the configuration's limit ([DL-14](../requirements/functional-requirements.md#dl-14)); `site` is the configuration's, `null` for the default's | no |
| `overCloudLimit { size, limit }` | A `FileTooLargeError` at the cloud's limit ([DL-18](../requirements/functional-requirements.md#dl-18)); the configuration's is not checked then | no |
| `sentBefore { sentAt, folderPath }` | A download of the same link whose latest attempt reached the reMarkable ([DL-6](../requirements/functional-requirements.md#dl-6)): the one that finished last, its `finishedAt` and folder | no |
| `plainHttp` | An `http:` link | no |

The configuration's accepted formats ([CO-4](../requirements/functional-requirements.md#co-4)) are not a check: the parse stage refuses them when the download runs.

Links, names and sites are never logged ([SE-5](../requirements/non-functional-requirements.md#se-5)): the manager logs nothing, and the transfer host only the preview's id.

### Still to come

- **The document's title, author, pages and cover**, from the kinds of file ([#182](https://github.com/AlbertoHdezCerezo/yoleo/issues/182) and later), and the file name from the site's answer.
- **Keeping the bytes for the start**, so starting the download does not fetch the file again.
- **The words the view shows** for each check (the New download view, [#334](https://github.com/AlbertoHdezCerezo/yoleo/issues/334)).

## Starting, recording and listing

Starting a download, following it, and listing the history ([UC8](../requirements/use-cases.md#uc8), [UC12](../requirements/use-cases.md#uc12), [UC14](../requirements/use-cases.md#uc14), [UC15](../requirements/use-cases.md#uc15); [DL-2](../requirements/functional-requirements.md#dl-2), [DL-13](../requirements/functional-requirements.md#dl-13), [DA-1](../requirements/functional-requirements.md#da-1), [DA-2](../requirements/functional-requirements.md#da-2), [HI-2](../requirements/functional-requirements.md#hi-2), [PE-1](../requirements/non-functional-requirements.md#pe-1)). Ticket: [#331](https://github.com/AlbertoHdezCerezo/yoleo/issues/331).

```
src/app/managers/downloads/start_manager.js    Downloads.Start, in the page
src/app/managers/downloads/list_manager.js     Downloads.List, in the page
src/app/events/jobs/job_queued.js              JobQueued ('jobs.queued'): a page saved a job pending; the worker pulls
src/app/events/downloads/download_changed.js   DownloadChanged { download, attempt } ('downloads.changed'), to every open page
src/app/downloads/download_recorder.js         DownloadRecorder, in the background: the worker's download jobs → their attempts → DownloadChanged
src/app/downloads/attempt_log_store.js         AttemptLogStore: the worker's log store, each job's lines also on its attempt
```

```js
const download = await Managers.Downloads.Start.call(context, { link, name, folderPath, folderForSite: true })
download.errors                   // the name or folder the model refused; nothing saved then
await download.latestAttempt()    // queued; failed with NO_ACCOUNT when no account is connected (DL-15)

const downloads = await Managers.Downloads.List.call()   // Download models, newest first
const attempts = await downloads[0].attempts()           // by number

DownloadChanged.subscribe(context, ({ download, attempt }) => …)   // every change of state or progress
```

`DownloadChanged` carries `download` and `attempt` as `toObject()`s, which a page turns back into models with `Download.fromObject` and `Attempt.fromObject` ([models.md](models.md#download-and-attempt)). A failure is a reason code (`'NO_ACCOUNT'`, `'SITE_UNREACHABLE'`, …) on the attempt's `failure`: the views word it ([SH-1](../requirements/functional-requirements.md#sh-1)).

### Downloads.Start

It runs in the page and does only short work, as every manager does ([managers.md](managers.md#managers-that-run-in-the-page)): it saves records and publishes two events, and the job runs in the background. It takes the page's application context, to publish them. `name` and `folderPath` are `null` for the link's name ([DL-4](../requirements/functional-requirements.md#dl-4)) and the configuration's folder. The page asks for the site's access at the reader's click, before calling it ([Site access](#site-access)).

1. **The folder flags** ([UC7](../requirements/use-cases.md#uc7)). `folderForSite` saves `folderPath` as the link's site's configuration, a new one or the folder of the one it has; `folderAsDefault`, as the default's. Both go through `Configurations.Save` ([managers.md](managers.md#the-configurations-managers)), so the model's rules hold: a configuration it refuses (no folder, a relative one) is not saved, and the download goes on. They are saved first, so the attempt takes the configuration as the reader just set it.
2. **The download.** `Download.start({ link, name, folderPath })` saves it and its attempt 1. A link, name or folder the model refuses comes back in the download's `errors`, and nothing is saved nor published. With no account connected, attempt 1 is `failed` with `NO_ACCOUNT`, the download is kept ([DL-15](../requirements/functional-requirements.md#dl-15)), and no job is saved: the view reads it on the attempt.
3. **The job.** A `Job` of type `JobType.DOWNLOAD`, pending in the fetch lane, queued at the attempt's `startedAt`, whose `input` is what the stages use: `attemptId`, `link`, the configuration's `sizeLimit` and `acceptedFormats`, the account's `cloudAccountId` as `accountId` (the cloud account the send stage checks the file goes to, [The account check](#the-account-check)), and the attempt's `folderPath` and `documentName` as `name`. The manager saves it, then publishes `JobQueued`: the vault tells nobody when a job is saved, so the background, hearing it, pulls ([workers.md](workers.md#starting-in-the-background)).
4. **The pages.** It publishes `DownloadChanged` with the download and its attempt, so the other open pages show it; the page that called it has the download it returns.

The attempt's `jobId` stays `null` while the job waits: the recorder sets it when the worker starts the job. So the page writes the attempt only before the job is saved, and the background only after: the two never write it at once ([models.md](models.md#attempt)).

### The DownloadRecorder

`startBackground` builds one, with the background's broadcaster and logger, and gives the worker its `recordJob` as `onJobChange` and its `recordProgress` as `onJobProgress` ([workers.md](workers.md#hearing-about-a-jobs-changes)). It only records jobs of type `download`, and finds each one's attempt by the `attemptId` in its input, which every lane hands on.

| It hears | It records on the attempt | Then |
|---|---|---|
| `recordJob(job)`, every change the worker saves, from started on | The document's `format` and `sizeBytes` once the fetch lane has read it (the send lane's input carries the parse stage's `format` and the fetch stage's `file`), its `documentId` once the job succeeded (its `output`, [DL-13](../requirements/functional-requirements.md#dl-13)); then `recordJob(job)`: the `jobId`, the state, steps, failure and `finishedAt` ([models.md](models.md#attempt)) | `DownloadChanged` |
| `recordProgress(job, progress)`, each stage's progress | `recordProgress({ done, total })`, `total` `null` when the site did not say the size. At most every `PROGRESS_INTERVAL_MS` (500 ms) per download; the progress that completes a stage always is | `DownloadChanged` |
| `recordLog(log)`, each line the worker's per-job logger writes | the line, through `attempt.logger()`, as one of the attempt's `Log`s, with its `stage` ([DA-2](../requirements/functional-requirements.md#da-2), [models.md](models.md#attempt)) | nothing |

The writes to one attempt go one after another, in the order heard: `steps` is saved whole, so two at once would undo each other ([models.md](models.md#attempt)). What `recordJob` throws is logged by the worker; what `recordProgress` throws, by the pipeline. `recordLog` never rejects: a line it cannot record is reported, by the error's name, to the recorder's own logger, the background's, whose lines it never records.

**The log.** The worker's logger keeps its lines in the background's `MemoryLogStore` through an `AttemptLogStore`, which also hands each line whose context names a job (`jobId`) to `recordLog`. So each attempt keeps the pipeline's and the worker's lines for its job, as its own logs (`await attempt.logs()`), until the pipeline logs through `attempt.logger()` itself (`fetch: started`, `fetch: done in 2.4 s`, `send: succeeded in 3.1 s`), which hold no link, name or folder ([pipeline.md](pipeline.md#logging), [SE-5](../requirements/non-functional-requirements.md#se-5)).

### Downloads.List

`Downloads.List.call()` reads every `Download` from the vault and returns them newest first, by `requestedAt` ([HI-2](../requirements/functional-requirements.md#hi-2)). Each one's attempts come from `download.attempts()`, by number.

### Not yet

- **Restart, Remove and Clear** ([#332](https://github.com/AlbertoHdezCerezo/yoleo/issues/332)); pause, resume and cancel from the views, after the MVP.
- **Downloads left running when the background stopped** ([#206](https://github.com/AlbertoHdezCerezo/yoleo/issues/206)): their attempts stay as last recorded until recovery marks them `interrupted`. So does an attempt whose job was never saved, when the page closed in the middle of `Downloads.Start`.
- **The models' own events** in place of `DownloadChanged`, and `JobQueued` emitted rather than published through the context ([#362](https://github.com/AlbertoHdezCerezo/yoleo/issues/362)). Until then the background's router also hears `JobQueued`, and answers it with a warning and an `EventFailed` nobody reads, as for every broadcast from a page ([managers.md](managers.md#the-account-managers)).
- **Reading the history at once.** `Download.search` and `download.attempts()` read the whole store each time; a long history wants one read of the attempts for the whole list, or indexes ([models.md](models.md#not-yet)).
- **The views** that render these: the New download view ([#334](https://github.com/AlbertoHdezCerezo/yoleo/issues/334)) and the Downloads view ([#336](https://github.com/AlbertoHdezCerezo/yoleo/issues/336), [#246](https://github.com/AlbertoHdezCerezo/yoleo/issues/246)).

Links, names and folders are the reader's: the managers and the recorder log none of them, only error names and job ids ([SE-5](../requirements/non-functional-requirements.md#se-5)).
