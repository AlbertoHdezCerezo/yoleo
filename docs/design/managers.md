# Managers

What a manager is: one thing YoLeo can be asked to do, written as a Rails service object, a `BaseManager` with one `call`; how the views find and run it; and the managers of each area. Tickets: [#157](https://github.com/AlbertoHdezCerezo/yoleo/issues/157), [#309](https://github.com/AlbertoHdezCerezo/yoleo/issues/309), [#378](https://github.com/AlbertoHdezCerezo/yoleo/issues/378).

## A manager is a service object

A manager is **one thing YoLeo can be asked to do**: list the configurations, disconnect the account, preview a link. It is written Rails-style, as a service object ([technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) › C4 model, consolidated for level 4 › "Level 4 · managers and models, Rails-style"):

- one class that extends `BaseManager` and defines one instance method, `call`, and nothing else to declare;
- `call` is thin: the **models** do the work, and **libraries** hold the technical logic (the pipeline, the reMarkable cloud, storage, the transfer host);
- it takes plain arguments and returns models, and throws the models' errors (`NoAccountError`, `RecordNotFoundError`): nothing declares its inputs, replies or rescues;
- its helpers are private instance methods (`#changed`), as a Rails service's are;
- a manager exists only where the UI needs one.

```
src/app/managers/
  base_manager.js                    BaseManager: the static call, and the call each manager defines
  errors.js                          NotImplementedError
  <area>/<name>_manager.js           a manager, Managers.<Area>.<Name>
```

```js
// src/app/managers/base_manager.js
export class BaseManager {
  static async call (...args) { return new this().call(...args) }   // runs the manager: a fresh instance each time
  async call () { throw new NotImplementedError(`${this.constructor.name} defines no call`) }
}

// src/app/managers/notices/mark_read_manager.js
export class MarkReadManager extends BaseManager {
  async call (ids) {
    return eachNotice(ids, notice => notice.markRead())
  }
}

// a view
const notices = await Managers.Notices.MarkRead.call(ids)   // the notices marked read
```

One instance runs one call, so two calls at once never share state. State that must last lives in the models' storage, never in the manager (code-quality §6). A manager that defines no `call` throws a `NotImplementedError`: a bug.

### Revised on 5 Dec 2026

The design's first draft gave every manager a `dependsOn`, reactions to other managers' events and a start-up hook, and the initialiser ordered start-up from the dependencies ("Level 4 · initialiser"). Alberto revised it on 5 Dec 2026: a manager is one endpoint and nothing else.

- **No `dependsOn`**: a manager depends on nothing but its models, so there is no start-up order to work out.
- **Reactions belong to models**: what must happen when something changes is the model's logic, not a manager listening to another.
- **Start-up work belongs to background services** (the worker, recovery), started by the background entry point ([background.md](background.md)), not by managers.

### Revised on 10 Dec 2026

Until then a manager was either a background endpoint, a `BaseManager` from `src/lib/managers/` with a DSL (`triggeredBy`, `repliesWith`, `rescues`), triggered by an event and run by an `Initializer` that gave it the background's services (`cloud`, `transfers`, `worker`), or a plain class with a static `call` run in the page. By then 14 of the 15 managers ran in the page, and the background's real work ran through the worker's lanes, not through managers. Alberto decided on 10 Dec 2026 ([#378](https://github.com/AlbertoHdezCerezo/yoleo/issues/378)): **a manager is a Rails-style service object, one class with one `call`, and nothing to declare.**

- **One shape for every manager**: `BaseManager` in `src/app/managers/` makes "a manager has one `call`" a rule of the code.
- **The manager library goes**: `src/lib/managers/`, its DSL, its `ManagerDefinition`, its `Initializer` and its `ManagerError`. The background starts no manager ([background.md](background.md)).
- **No result classes**: a manager returns models; a batch returns the models it changed or removed (below), and `BatchOutcome` goes.
- **No services**: a manager makes what it needs itself, `RemarkableCloudConnection.instantiate()` for the cloud and `TransferHost.instantiate()` for a file to read; a spec gives a fake instead.
- **Downloads.Preview**, the last background manager, runs in the page ([downloads.md](downloads.md#previewing)).

Events become notifications only, and request and reply messaging goes, in [#362](https://github.com/AlbertoHdezCerezo/yoleo/issues/362).

## Finding the managers

Managers are found like the components: `scripts/registries.js` writes `src/app/managers/index.js`, one namespace per area folder, at any depth, from the files ending in `_manager.js`. `notices/mark_read_manager.js`, which exports `MarkReadManager`, is `Managers.Notices.MarkRead`, and a manager in a nested folder (`downloads/lanes/run_manager.js`) would be `Managers.Downloads.Lanes.Run`. `base_manager.js` is the base class: the registry leaves out every file whose name starts with `base_`. Adding a manager is adding its file.

## Nothing at load time

Importing a manager, or the models it uses, does nothing at load time: no database opened, no listener registered, nothing started. The `code-reviewer` checks it, and the popup's bundle size is looked at once the first managers exist.

## Never logged

A manager writes no log of its own. What its libraries log names an outcome, never a link, a file or folder name, an account id or an e-mail address ([SE-5](../requirements/non-functional-requirements.md#se-5)).

## Managers that run in the page

Every manager runs in the page and is called directly. Alberto settled it for the first ones on 8 Dec 2026 ([#309](https://github.com/AlbertoHdezCerezo/yoleo/issues/309)), and for every manager on 10 Dec 2026 ([#378](https://github.com/AlbertoHdezCerezo/yoleo/issues/378), above): reading records and writing one whose model holds every rule, connecting and unpairing the account, asking the reMarkable cloud for something, previewing a link. Work that must outlive the page runs in the background worker's lanes, not in a manager.

The extension's pages and its background share an origin, so they share the same IndexedDB vault: a page reads and writes the models as the background does, with no round trip. A page manager does only short work (one read, one save, or one question to the cloud the page waits for), since the popup may close at any moment. When it has to tell other pages that something changed, it takes the page's application context and publishes through it (`context.publish(event)`, [messaging.md](messaging.md#the-contract)); Alberto decided it for the Account managers on 8 Dec 2026 ([#329](https://github.com/AlbertoHdezCerezo/yoleo/issues/329)).

```js
// src/app/managers/configurations/save_manager.js
export class SaveManager extends BaseManager {
  async call ({ id, ...values }) {
    const configuration = id == null ? new DownloadConfiguration(values) : await this.#changed(id, values)
    await configuration.save()
    return configuration                  // saved when its errors are empty
  }
}

// a Configurations view
const configuration = await Managers.Configurations.Save.call(values)
if (configuration.errors.length > 0) this.errorsValue = configuration.errors.map(error => error.toObject())
```

**A batch** (several ids at once) goes item by item, in turn, so its writes never race, and never stops at a failure ([SH-5](../requirements/functional-requirements.md#sh-5)). It returns the models it changed or removed, in the order given: a record that is gone (another page removed it) is skipped, and so is one the model refuses to change for a rule the view already knows (the default configuration, never deleted). The view compares what it gets with what it asked for. Until [#378](https://github.com/AlbertoHdezCerezo/yoleo/issues/378) a batch returned a `BatchOutcome` (`succeeded`, and a `BatchFailure { id, reason }` for each other id); Alberto dropped it on 10 Dec 2026, as a manager returns models.

### The Configurations managers

The first page managers, behind the Configurations view ([UC36](../requirements/use-cases.md#uc36)–[UC40](../requirements/use-cases.md#uc40)). Each finds, changes and saves a `DownloadConfiguration` ([models.md](models.md#downloadconfiguration)), which holds every rule.

| Manager | Called with | Returns |
|---|---|---|
| `Configurations.List.call()` | nothing | The default first, created if needed ([CO-1](../requirements/functional-requirements.md#co-1)), then the websites' by name (`DownloadConfiguration.sites()`). |
| `Configurations.Save.call(values)` | `kind`, `site`, `folderPath`, `sizeLimit`, `acceptedFormats`; the `id` of one that exists | The configuration: saved when its `errors` are empty; nothing is saved otherwise. |
| `Configurations.Delete.call(ids)` | the ids | The configurations deleted. The default is never deleted, and an id with no configuration is skipped. |

- **Saving.** Without an `id`, the configuration is built as given; the model refuses a second default (`isTheOnlyDefault`). With one, the stored configuration is found and only its `site`, `folderPath`, `sizeLimit` and `acceptedFormats` change: its `kind` never does. A website that has a configuration already breaks `siteIsUnique` on `site`, so the view can offer to edit it (UC37). An `id` with no configuration raises the storage library's `RecordNotFoundError`: the view's list was out of date.
- **Not yet.** Creating the default when the background starts, so a page and the background never both create one on first use.

Website names and folder paths are the user's: never in a log line or an error message ([SE-5](../requirements/non-functional-requirements.md#se-5)).

### The Notices managers

Behind the Notices view ([UC51](../requirements/use-cases.md#uc51) – [UC54](../requirements/use-cases.md#uc54), [UC65](../requirements/use-cases.md#uc65), [UC66](../requirements/use-cases.md#uc66)). Each reads or writes `Notice`s ([models.md](models.md#notice)) in the page. **Notices have no events but one** (Alberto, 8 Dec 2026): events are for what happens in the background, and listing, marking and removing a notice is not. The background records a notice as work ends, and saving it publishes the model's own event, `Notice.Events.NoticeCreated` ([models.md](models.md#events)), so the open pages show it on top. A change made in one page reaches another page when it lists the notices again.

| Manager | Called with | Returns |
|---|---|---|
| `Notices.List.call()` | nothing | Every `Notice`, newest first (`Notice.newestFirst()`). |
| `Notices.MarkRead.call(ids)` | the ids | The notices marked read; a notice another page removed is skipped. |
| `Notices.MarkAllRead.call()` | nothing | The notices that were unread, now read. |
| `Notices.Delete.call(ids)` | the ids | The notices removed; one already gone is skipped. |
| `Notices.Clear.call()` | nothing | Every notice there was, now removed. The view asks first ([SH-4](../requirements/functional-requirements.md#sh-4)). |

The batches go through `eachNotice(ids, work)` (`src/app/managers/notices/each_notice.js`): in turn, so the writes never race, and a notice that is gone is skipped and never stops the others ([SH-5](../requirements/functional-requirements.md#sh-5)). A notice's title and message may hold a document's name: never logged ([SE-5](../requirements/non-functional-requirements.md#se-5)).

## The Account managers

Connecting YoLeo to a reMarkable account, showing it and disconnecting it ([UC1](../requirements/use-cases.md#uc1), [UC2](../requirements/use-cases.md#uc2), [UC4](../requirements/use-cases.md#uc4)); ticket [#329](https://github.com/AlbertoHdezCerezo/yoleo/issues/329). YoLeo connects through the browser's sign-in at my.remarkable.com ([remarkable-cloud.md](remarkable-cloud.md#connecting)): there is no pairing code, which stays for the internal API later. The model holds the rules ([models.md](models.md#account)).

**All three run in the page** (Alberto, 8 Dec 2026): the page waits for the whole of the work, and nothing of it belongs in the background. The page shares the vault with the background, and may reach the cloud itself (the extension's host permissions cover its pages). Connect and Unpair take the page's application context, to tell the other open pages the cloud's state changed with `CloudStatusChanged { state }` (`'cloud.statusChanged'`: `connected`, `notConnected`, `noAccess`; `src/app/events/cloud/`).

| Manager | Called with | Returns | Throws | Publishes |
|---|---|---|---|---|
| `Account.Connect.call(context)` | the page's context | the `Account`, connected | `BaseApi.AccessLostError` (nobody is signed in), `AccountAlreadyConnectedError` ([PA-3](../requirements/functional-requirements.md#pa-3)), `BaseApi.NetworkError` (no answer), any other `CloudError` | `CloudStatusChanged { state: 'connected' }` |
| `Account.Unpair.call(context)` | the page's context | the `Account`, now `disconnected` | `NoAccountError` (no account in use) | `CloudStatusChanged { state: 'noAccess' }` |
| `Profile.Show.call()` | nothing | the `Account` in use, or `null` | — | — |

The views read the account's `status`, `connectedAt`, `accessLostAt` and `accessLostReason` ([PA-2](../requirements/functional-requirements.md#pa-2)). It holds no e-mail address: YoLeo keeps none ([SE-8](../requirements/non-functional-requirements.md#se-8)).

- **`Account.Connect`** asks the cloud who is signed in (`api.connect`, renewing the web session once; `api` is the reMarkable API it is given, `WebApi` unless a spec gives a `FakeApi`), then `Account.connect({ cloudAccountId })` records it, reusing the record of an account that connected before ([PA-7](../requirements/functional-requirements.md#pa-7)). On `AccessLostError` the view asks the user to sign in at my.remarkable.com and press Connect again. Nothing is stored or published but on success.
- **`Account.Unpair`** takes the account in use (`Account.current()`): a connected one is disconnected ([PA-4](../requirements/functional-requirements.md#pa-4)), one whose access was lost is cleared ([PA-6](../requirements/functional-requirements.md#pa-6)). The record stays, and its history with it. Nothing is asked of the cloud: the browser's sign-in at my.remarkable.com is the user's, and stays.
- **`Profile.Show`** only reads the record: no context, no cloud call.
- **The background's cloud connection** is not told: it notices. `RemarkableCloudConnection#connectedRemarkableCloudAccount` reads the connected `Account` each time, and connects again once when the account it kept is not that one ([background.md](background.md#cloud-the-remarkablecloudconnection)).

```js
try {
  const account = await Managers.Account.Connect.call(context)   // the Account, connected
} catch (error) {
  // BaseApi.AccessLostError, AccountAlreadyConnectedError, BaseApi.NetworkError: the view says which
}
await Managers.Account.Unpair.call(context)   // the Account, disconnected; NoAccountError when none
await Managers.Profile.Show.call()            // the Account in use, or null
```

**Not yet.** The pairing code (the internal API), the cloud's status check (`Cloud.Check`), and what downloads do when the account is unpaired. The background's router answers a page's broadcast with a warning and an `EventFailed` nobody reads, as it has no handler for it.

The managers write no log; the cloud library's never holds an id or an e-mail address ([SE-5](../requirements/non-functional-requirements.md#se-5)).

## The Pages manager

`Pages.Scan.call()` ([#327](https://github.com/AlbertoHdezCerezo/yoleo/issues/327)), behind New download, gives the `DocumentLink`s of the page the reader is on, in page order. It throws `NoPageError` (`src/app/managers/pages/errors.js`) or `PageUnreadableError` (`src/lib/browser/errors.js`), which New download tells apart. It reads the tab with the browser library's classes, in `src/lib/browser/` ([browser.md](browser.md#tabs-and-pages)): `Tab`, a browser tab, and `Page`, the inert copy of its page. Each takes the browser's API unless given a fake (`test/support/browser/fake_tabs.js`).

**Why it runs in the page.** The popup, the side panel and the Manager are extension pages, so they may use `tabs` and `scripting` themselves, with the access the reader's click gave (`activeTab`). Scanning is short and holds no token. The page can also ask the browser which tab it is, which the background cannot.

**Which tab it reads.** Only the Manager is a tab: `Tab.current()` (`tabs.getCurrent()`) is `null` in the popup and the side panel.

- **The popup and the side panel:** `Tab.active()`, the active tab of the page's own window (`tabs.query({ active: true, currentWindow: true })`).
- **The Manager:** `tab.opener()`, the tab it was opened from. The browser keeps it as the Manager tab's `openerTabId`, so YoLeo stores nothing; whatever opens the Manager passes `openerTabId` to `tabs.create`. A Manager opened on its own, or whose tab is closed, has none: `NoPageError`. It reads whatever that tab shows now.
- **Either way:** a tab that shows no web page YoLeo may read (`chrome:`, `about:`, a file, an address the browser hides) raises `PageUnreadableError`, as does a page the browser refuses to run in.

Then `Tab#page()` copies the page into YoLeo's page and runs the scanner on the copy ([link-scraper.md](link-scraper.md#how-new-download-reads-the-readers-page)).

Links, page addresses and pages are the reader's: never in a log line or an error message ([SE-5](../requirements/non-functional-requirements.md#se-5)).

## The Cloud and Folders managers

[#328](https://github.com/AlbertoHdezCerezo/yoleo/issues/328). Both only ask the reMarkable cloud, so they run in the page and are called directly, with no event (Alberto, 8 Dec 2026). Each reads the cloud through a `RemarkableCloudConnection` of the page's own, `RemarkableCloudConnection.instantiate()` (`WebApi.connect`, its logs in memory), which a spec replaces with one on `FakeApi`. The extension's pages send the cloud's requests as the background does: same origin, same host access, same web session.

| Manager | Called with | Returns |
|---|---|---|
| `Cloud.ConnectivityCheck.call()` | nothing | The cloud's state, one of `CloudStatusChanged`'s `CONNECTED`, `NOT_CONNECTED` or `NO_ACCESS` (`checking` is the app layout's own, while it waits). |
| `Folders.List.call({ parentId })` | a folder's id, or nothing (`null`) for the top level | The `TreeFolder`s in it, by name. |

**Cloud.ConnectivityCheck**, behind the cloud's status the app layout shows when a page opens and checks again when it is pressed ([UC45](../requirements/use-cases.md#uc45), [PE-1](../requirements/non-functional-requirements.md#pe-1)). It calls the connection's `checkConnectivity()`, which connects, validates the account and checks it ([background.md](background.md#cloud-the-remarkablecloudconnection)):

| What happens | The state |
|---|---|
| The check passes | `connected` |
| `NoAccountError`, or `AccessLostError` (recorded on the account by the `RemarkableCloudConnection`, [PA-5](../requirements/functional-requirements.md#pa-5); the pages and the background share the vault) | `noAccess` |
| `NetworkError` | `notConnected` |

Any other error (a `ProtocolError`, [SH-8](../requirements/functional-requirements.md#sh-8), or a bug) is thrown; the app layout shows it as not connected. It publishes nothing: the other open pages learn of a change from the Account managers' `CloudStatusChanged` ([#329](https://github.com/AlbertoHdezCerezo/yoleo/issues/329)), and each page checks for itself when it opens.

**Folders.List**, behind the folder picker ([DL-5](../requirements/functional-requirements.md#dl-5), [UC7](../requirements/use-cases.md#uc7)). The cloud lists every folder at once (`listFolders()`, which leaves out the trash) and knows only each one's parent, so the picker asks for one level at a time, as it opens it. The account's `fileSystem.folderTree()`, a `FolderTree` ([remarkable-cloud.md](remarkable-cloud.md#file-system)), gives the folders in `parentId`, sorted by name, each a `TreeFolder` with `PickerFolder`'s fields but its children ([#207](https://github.com/AlbertoHdezCerezo/yoleo/issues/207)): `id`, `name`, `path` from its ancestors (`/Books/Novels`) and `hasChildren`, whether any folder is in it. An id no folder has gives none. It throws `NoAccountError` with no account ([DL-15](../requirements/functional-requirements.md#dl-15)), and the cloud's `AccessLostError` or `NetworkError` when it cannot be read: the picker says "Folders can't be listed right now."

**A folder just created.** The page's connection is not the background's, so it does not know the folders the send stage has just created until the cloud lists them, which can take minutes ([remarkable-cloud.md](remarkable-cloud.md#file-system), [#292](https://github.com/AlbertoHdezCerezo/yoleo/issues/292)): for that while, the picker does not show such a folder. The memory cannot move to the vault, as folder names are never stored ([SE-8](../requirements/non-functional-requirements.md#se-8)).

Folder names and paths are the user's: never logged ([SE-5](../requirements/non-functional-requirements.md#se-5)) nor stored (SE-8). The picker lists them each time; nothing is cached.

## The Downloads managers

`Downloads.Preview.call(link)` ([#330](https://github.com/AlbertoHdezCerezo/yoleo/issues/330), moved to the page by [#378](https://github.com/AlbertoHdezCerezo/yoleo/issues/378)), behind New download, gives the `Preview` of a link: the file's format and size, the name and folder a download of it would have, and the checks the view shows ([UC5](../requirements/use-cases.md#uc5), [DL-5](../requirements/functional-requirements.md#dl-5)). It throws `NoAccountError` with no account connected, fetching nothing ([DL-15](../requirements/functional-requirements.md#dl-15)). It reads the file through a transfer host of the page's own, `TransferHost.instantiate()`, which a spec replaces with one on a fake site, and keeps nothing: the popup closing mid-preview is harmless. What it does is in [downloads.md](downloads.md#previewing).

The Downloads list's managers ([#336](https://github.com/AlbertoHdezCerezo/yoleo/issues/336), decided with Alberto on 10 Dec 2026) list the downloads and act on them in the page, each through the models, which hold every rule ([models.md](models.md#download)). The page waits for each: one read or a few saves.

| Manager | Called with | Returns | Tells the other pages |
|---|---|---|---|
| `Downloads.List.call()` | nothing | Every `Download`, newest first (`requestedAt`); the Downloads section loads each one's attempts with `download.attempts()`. | — |
| `Downloads.Pause.call(ids, context)` | the ids, the page's context | The downloads paused (`download.pause()`, [UC9](../requirements/use-cases.md#uc9), [UC60](../requirements/use-cases.md#uc60)). | `DownloadChanged { download, attempt }` for each |
| `Downloads.Resume.call(ids, context)` | the same | The downloads resumed (`download.resume()`, [UC10](../requirements/use-cases.md#uc10), [UC61](../requirements/use-cases.md#uc61)): a paused one queued again, an interrupted one with a new attempt. A notice's "Resume both" ([UC35](../requirements/use-cases.md#uc35)). | `DownloadChanged` for each |
| `Downloads.Cancel.call(ids, context)` | the same | The downloads cancelled (`download.cancel()`, [UC11](../requirements/use-cases.md#uc11), [UC62](../requirements/use-cases.md#uc62)). | `DownloadChanged` for each |
| `Downloads.Restart.call(ids, context)` | the same | The downloads with a new attempt (`download.downloadAgain()`, [UC18](../requirements/use-cases.md#uc18), [UC19](../requirements/use-cases.md#uc19)): a failed notice's "Try again", among others. With no account connected the new attempt fails at once ([DL-15](../requirements/functional-requirements.md#dl-15)), and the download comes back `failed`. | `DownloadChanged` for each |
| `Downloads.Remove.call(ids, context)` | the same | The downloads removed with their attempts (`download.destroy()`, [UC20](../requirements/use-cases.md#uc20), [UC21](../requirements/use-cases.md#uc21)). | one `DownloadsRemoved { ids }`, when any was |
| `Downloads.Clear.call(context)` | the page's context | Every finished download, removed ([UC22](../requirements/use-cases.md#uc22)), as Remove does. The view asks first ([SH-4](../requirements/functional-requirements.md#sh-4)). | as Remove |

The batches go through `eachDownload(ids, work)` (`src/app/managers/downloads/each_download.js`), as the Notices managers go through `eachNotice`: in turn, never stopping ([SH-5](../requirements/functional-requirements.md#sh-5)). A download that is gone is skipped, and so is one the model refuses in its state (`DownloadStateError`): sending already started for a pause or a cancel, an attempt under way for a restart or a removal. No reason comes back: the section compares what it gets with what it asked for, and says the others couldn't be changed. A manager tells the other open pages through the page's context, as the Account managers do ([messaging.md](messaging.md#broadcasts)), until [#362](https://github.com/AlbertoHdezCerezo/yoleo/issues/362) moves them to the models' own events.

**Not yet: the worker.** Pausing, resuming, cancelling and restarting change the attempt in the vault, and the worker is not told yet: a job keeps running, and its recorder would write over a pause. Telling the worker, and having it stop or pull, is [#331](https://github.com/AlbertoHdezCerezo/yoleo/issues/331)'s and [#332](https://github.com/AlbertoHdezCerezo/yoleo/issues/332)'s, with the page → background events of [#362](https://github.com/AlbertoHdezCerezo/yoleo/issues/362).

## Not yet

The managers of each area; how a page that queues a job tells the background worker to pull (Downloads.Start, [#331](https://github.com/AlbertoHdezCerezo/yoleo/issues/331)); recovery in the background ([#206](https://github.com/AlbertoHdezCerezo/yoleo/issues/206)); events as notifications only ([#362](https://github.com/AlbertoHdezCerezo/yoleo/issues/362)).
