# The background

The background is YoLeo's long-running side: a service worker in Chrome, a non-persistent background script in Firefox (still MV2 until its own milestone ticket). Nothing a page asks for happens until it runs. This document covers its entry point: what it starts and in which order. It follows the [technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc), C4 model, consolidated for level 4: Level 2 · Containers (the background) and Level 4 · initialiser. Ticket: [#306](https://github.com/AlbertoHdezCerezo/yoleo/issues/306).

```
src/app/initializers/
  background.js          the entry point: one call, with the real browser
  start_background.js    startBackground: logger, database, router, broadcaster, worker, first pull
src/app/utils/
  remarkable_cloud_connection.js    RemarkableCloudConnection: the one connection to the cloud account
src/app/models/
  database_schema.js     DATABASE_VERSION and DATABASE_STORES
```

## The entry point

The manifest names `app/initializers/background.js` for both browsers: `"chromium:service_worker"` and `"firefox:scripts"` with `"firefox:persistent": false`. Extension.js bundles it into one file, `background/service_worker.js` in the Chrome build and `background/scripts.js` in the Firefox one. The file is one call:

```js
startBackground({ browser: extensionApi() })
```

The managers run in the pages ([managers.md](managers.md)): the background starts none. `extensionApi()` gives the extension APIs of the browser the build is for: `chrome` in the Chrome build, `browser` in the Firefox one ([browser.md](browser.md)). `startBackground` takes them as an argument, so the specs give a fake browser instead.

## What it starts, in order

`startBackground` is synchronous, and awaits nothing:

1. a `Logger`, on a `MemoryLogStore` for now, as nothing reads the background's logs yet (where they are kept is decided with the logs view). Its context names the background only, `{ context: 'background' }` ([SE-5](../requirements/non-functional-requirements.md#se-5));
2. the database: `Database.open(…)` starts opening it, and the promise goes to `BaseModel.useDatabase`;
3. the `EventRouter` and the `EventBroadcaster`, on the browser's `runtime`; the broadcaster also goes to `BaseModel.usePublisher`, so the models' events reach the open pages ([models.md](models.md#events));
4. the worker and what its stages share ([below](#the-worker-and-what-it-shares)): the `RemarkableCloudConnection`, the `TransferHost` and the `BackgroundWorker`. Building them sends nothing: the cloud is connected on first use;
5. `router.listen()`: no manager registers with it any more, so a page's request gets an `EventFailed`, until [#362](https://github.com/AlbertoHdezCerezo/yoleo/issues/362) removes request and reply messaging;
6. `JobQueued.subscribe(…)`, on a `MessageClient` of the background's: a page that saved a job pending publishes it, and the worker pulls ([workers.md](workers.md#starting-in-the-background));
7. `worker.pull()`, not awaited, which starts the jobs left pending once the database is open; a failure is logged by its name, as for every pull.

The browser stops the background after 30 seconds idle, and wakes it for a message only if its listener was added synchronously, at the top level (code-quality §6). So the router, and the `JobQueued` listener, listen before anything is awaited, the opening of the database included, and every message gets a reply, an `EventFailed` at worst, never silence ([PE-1](../requirements/non-functional-requirements.md#pe-1)).

## The worker and what it shares

The background worker, and the cloud connection and transfer host its stages share, built once by `startBackground`. Until [#378](https://github.com/AlbertoHdezCerezo/yoleo/issues/378) they were also the managers' services; the managers now run in the pages and make what they need themselves (`RemarkableCloudConnection.instantiate()`, `TransferHost.instantiate()`). Tickets: [#326](https://github.com/AlbertoHdezCerezo/yoleo/issues/326), [#205](https://github.com/AlbertoHdezCerezo/yoleo/issues/205).

```js
const cloud = new RemarkableCloudConnection({ connect: WebApi.connect, logger })
const transfers = new TransferHost({ downloader, uploader, connect: () => cloud.checkConnectivity(), logger })
const isADownload = job => job.type === JobType.DOWNLOAD
const worker = new BackgroundWorker({
  logger,                                                                                  // the background's
  jobLogger: async job => isADownload(job) ? (await Attempt.forJob(job)).logger() : null,  // a download's lines are its attempt's
  onJobChange: job => isADownload(job) ? Attempt.followJob(job) : undefined,               // its attempt follows it
  lanes: [fetching, sending]                                                               // their stages use transfers
})
```

`startBackground` takes `connect` (`WebApi.connect`) and `fetch` (the browser's) as options, so the specs give a `FakeApi` and a fake site instead.

### `cloud`: the RemarkableCloudConnection

YoLeo's connection to the account signed in to reMarkable in this browser, through its cookies (`WebApi.connect`): YoLeo never sees a token. Naming: YoLeo's `Account` model is the *YoLeo account*, and the library's `WebApi.Account` the *reMarkable cloud account*.

Connecting to the cloud account costs requests, so the background keeps one connection, which the transfer host connects through for every send: a folder the send stage creates is one the next send knows, as the web API's file system remembers the folders it created ([remarkable-cloud.md](remarkable-cloud.md#file-system)).

| Method | What it does |
|---|---|
| `connectedRemarkableCloudAccount()` | The browser's signed-in reMarkable cloud account, validated against YoLeo's `Account.connected()` (below): connected on first use and kept. Two calls at once connect once. A failure is not kept: the next call connects again. What a page manager that reads the cloud uses. |
| `checkConnectivity()` | That account, checked now with its own `checkConnectivity()` ([remarkable-cloud.md](remarkable-cloud.md#checking-connectivity)), which reads the signed-in user again: a kept account is not trusted after the browser signed in to another account or out. A lost access the check finds is recorded as `connectedRemarkableCloudAccount()` records it (below). It gives the account: the transfer host calls it before every send and sends with it; Cloud.ConnectivityCheck ([managers.md](managers.md#the-cloud-and-folders-managers)) only needs the check. |
| `RemarkableCloudConnection.instantiate()` | A connection of a page's own, with `WebApi.connect` and its logs in memory, for the managers that run in the page and ask the cloud ([managers.md](managers.md#the-cloud-and-folders-managers)). It is not the background's, so it does not know the folders the background just created. |

`connectedRemarkableCloudAccount()` (and so `checkConnectivity()`) refuses to read a library that is not the connected account's:

- no YoLeo account connected → `NoAccountError`, and the cloud is not called ([DL-15](../requirements/functional-requirements.md#dl-15));
- the kept account is not YoLeo's → the connection is dropped and made again, once: the user may have connected another account from a page since, as the Account managers run there ([managers.md](managers.md#the-account-managers));
- the cloud says nobody is signed in (`AccessLostError`, `'signed-out'`, when connecting or, for `checkConnectivity()`, when checking, which says `'another-account'` too when the browser signed in to another account since), or the signed-in account's id, newly connected, is not the YoLeo account's `cloudAccountId` → the YoLeo account records its access as lost (`loseAccess('signed-out' | 'another-account')`, [PA-5](../requirements/functional-requirements.md#pa-5)), the kept connection is dropped, and the `AccessLostError` is thrown (`BaseApi.AccessLostError`, `'another-account'`, for the second, as no API call failed).

Logs name the outcome only (connected, could not connect and the error's name, access lost and its reason, disconnected): never an id, an e-mail address or a folder name ([SE-5](../requirements/non-functional-requirements.md#se-5)).

### `transfers`: the transfer host

The `TransferHost` ([transfer.md](transfer.md#the-transfer-host)), with a `Downloader` on the browser's `fetch` and an `Uploader`, connecting through the `RemarkableCloudConnection` (`connect: () => cloud.checkConnectivity()`), which it asks before every send. So a download only goes to YoLeo's account, as signed in to the browser at that moment: never to another reMarkable account signed in since, whose lost access is recorded on YoLeo's account at once ([PA-5](../requirements/functional-requirements.md#pa-5)), as for a page manager. With no YoLeo account connected any more, the send fails for `NO_ACCOUNT`. The host then validates that the account is the job's (#140). It is built once, here, for the download lanes: the worker's fetch, parse and send stages use it, so a file fetched in the fetch lane is the one the send lane sends. Previewing a link reads the file in the page, through a host of the page's own ([downloads.md](downloads.md#previewing)).

### `worker`: the BackgroundWorker

The `BackgroundWorker` ([workers.md](workers.md#starting-in-the-background)), with the fetch lane (fetch and parse, `FETCH_CONCURRENCY` at once) and the send lane (`SEND_CONCURRENCY`, one at a time). Its fetch stage asks a `SiteAccess` on `browser.permissions` whether it may fetch from the link's site, so `startBackground` takes the browser's `permissions` as well as its `runtime`. It pulls at start-up, after each job it runs, and when a page publishes `JobQueued`.

A download job's attempt follows each change to the job the worker saves (`Attempt.followJob`), and the job's lines, the pipeline's among them, are the attempt's own logs (`attempt.logger()`); the stages record the document and its progress on the attempt themselves ([downloads.md](downloads.md#following-a-download-in-the-background)). The attempt and its download publish their own events as they are saved, through the broadcaster, so the open pages hear of them. What fails there is logged to the background's logger, by the error's name, and the job goes on.

## A database that is still opening

`Database.open` is asynchronous, and the router must listen before it resolves. `BaseModel.useDatabase` takes a promise of the database as well as the database: every model operation is already asynchronous, so the model store awaits it before touching a store. The worker's first pull, while the database opens, waits for it, then runs.

If the opening fails (a `StorageError`: the browser refused it, or a newer version is on disk), the background logs the error's name, and every model operation rejects with that error: the worker's first pull fails, logged by its name. Nothing is retried here: the next start of the background opens it again.

## The stores

`DATABASE_STORES` lists every store an app model declares with `storedIn` (`accounts`, `downloadConfigurations`, `jobs`, `downloads`, `attempts`, `notices`), and `DATABASE_VERSION` is 3. A spec reads each model in `src/app/models/` and fails when its store is missing from the list, so a new model cannot forget it. Adding a store raises the version by one: `Database.open` creates the missing stores on upgrade ([storage.md](storage.md#where-the-data-lives)).

## Still to come

- **Recovery** ([#206](https://github.com/AlbertoHdezCerezo/yoleo/issues/206)): at start, jobs the background was running when it stopped are taken up again.
- **A persistent log store**, with the logs view.
