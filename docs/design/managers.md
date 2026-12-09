# Managers

How a page asks the background to do something: the `BaseManager` base class, the declarations a manager uses to say what triggers it and what it may reply, how pages trigger it and how the background runs it, and the `Initializer` that connects every manager to the event router. Ticket: [#157](https://github.com/AlbertoHdezCerezo/yoleo/issues/157).

## A manager is one endpoint

A manager is **one thing YoLeo can be asked to do**: start a download, disconnect the account. It is written Rails-style, like a controller action ([technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) › C4 model, consolidated for level 4 › "Level 4 · managers and models, Rails-style"):

- its `static {}` block declares the event that triggers it, the events it may reply with, and which exception gives which reply, so the whole contract reads in one place;
- its `run(event)` is thin: the **models** do the work, and **libraries** hold the technical logic (the pipeline, the reMarkable cloud, storage);
- a manager exists only where the UI needs one.

Triggers and replies are ordinary events ([events.md](events.md)): a reply is an event whose `replyTo` is the trigger's `eventId`. They are declared `BaseEvent` classes written with the managers that use them, in `src/app/events/<area>/`; the managers live in `src/app/managers/<area>/`.

```
src/lib/managers/
  index.js                           re-exports BaseManager, Initializer and ManagerError
  base_manager.js                    BaseManager: trigger, handle, run, reply, publish
  definition.js                      ManagerDefinition: the trigger, the replies, the rescues
  mixins/manager_definition_dsl.js   ManagerDefinitionDsl: triggeredBy, repliesWith, rescues
  initializer.js                     Initializer: start
  errors.js                          ManagerError
src/app/managers/<area>/<name>_manager.js
src/app/events/<area>/<name>.js
```

### Revised on 5 Dec 2026

The design's first draft gave every manager a `dependsOn`, reactions to other managers' events and a start-up hook, and the initialiser ordered start-up from the dependencies ("Level 4 · initialiser"). Alberto revised it on 5 Dec 2026: a manager is one endpoint and nothing else.

- **No `dependsOn`**: a manager depends on nothing but its models, so there is no start-up order to work out.
- **Reactions belong to models**: what must happen when something changes is the model's logic, not a manager listening to another.
- **Start-up work belongs to background services** (the worker, recovery), started by the background entry point ([background.md](background.md)), not by managers.

## A manager, start to finish

```js
// src/app/events/downloads/start_download.js, download_started.js, no_account.js
class StartDownload extends BaseEvent { static { this.named('downloads.start'); this.field('link', String, { required: true }); this.field('name', String) } }
class DownloadStarted extends BaseEvent { static { this.named('downloads.started'); this.field('download', Object, { required: true }) } }
class NoAccount extends BaseEvent { static { this.named('downloads.noAccount') } }

// src/app/managers/downloads/start_manager.js
export class StartManager extends BaseManager {
  static {
    this.triggeredBy(StartDownload)
    this.repliesWith(DownloadStarted, NoAccount)
    this.rescues(NoAccountError, NoAccount)
  }

  async run (event) {                  // event: a StartDownload, validated; event.sender, event.eventId
    const download = await Download.start({ link: event.link, name: event.name })
    return this.reply(DownloadStarted, { download: download.toObject() })
  }
}

// a page
const reply = await StartManager.trigger(context, { link })
reply instanceof DownloadStarted     // or NoAccount, EventRejected, EventFailed

// the background script, at its top level
new Initializer({ managers: Managers, router, broadcaster, logger, services: { cloud, transfers } }).start()
```

## The declarations

In the manager's `static {}` block, built like every declared class in YoLeo on the declarations library ([declarations.md](declarations.md)): `ManagerDefinitionDsl`, which `BaseManager` extends itself with, writes into the class's `ManagerDefinition`.

| Declaration | What it does |
|---|---|
| `this.triggeredBy(Event)` | The event class that triggers it. Required; one per manager (declaring it again replaces it), and no two managers share one. |
| `this.repliesWith(...Events)` | The event classes it may reply with. `EventRejected` and `EventFailed` come with every manager. |
| `this.rescues(ErrorClass, Event, fields = (error) => ({}))` | When `run` throws an `ErrorClass` (or a subclass of it, as Rails' `rescue_from`), reply with `Event`, its fields built from the exception. Tried in declaration order: the first that matches wins. |

**Inheritance.** Each class's definition (`Manager.definition`) starts as a copy of its parent's, so a subclass adds replies and rescues without changing its parent.

**The definition is validated once,** the first time the manager is used (`trigger`, a new instance, or the initialiser). A wrong declaration raises the declarations library's `DeclarationError`, whose `owner` names the manager:

- no `triggeredBy`;
- a trigger, a reply or a rescue's reply that is not a `BaseEvent` class;
- a `rescues` whose reply the manager does not `repliesWith` (`EventRejected` and `EventFailed` need no declaring).

It also validates the definition of every event it names, so an event with wrong declarations raises its own `DeclarationError` when the background starts.

## Triggering, on a page

`Manager.trigger(context, fields)` builds the trigger with the page as its `sender` and sends it with `context.send(event, replies)`, `replies` being the events the manager declares. `context` is the page's application context ([messaging.md](messaging.md#application-context)): its `MessageClient`, which knows which page it is (`sender`), or, in Storybook and the specs, a `MockApplicationContext`. It resolves with the reply as an instance of its class, and never rejects ([PE-1](../requirements/non-functional-requirements.md#pe-1)):

| What happens | The reply |
|---|---|
| The fields do not validate | An `EventRejected` with their `validationErrors`, at once; nothing is sent. |
| The manager replies | One of the events it declares, `EventRejected` or `EventFailed`. |
| No reply comes | An `EventFailed`, `reason: 'NO_REPLY'` (see [messaging.md](messaging.md#an-event-and-its-reply)). |

A field the trigger does not declare is a bug in the page: it raises the events library's `ArgumentError`.

## Running, in the background

The initialiser gives each trigger to `handle(message, { sender })` of a **fresh instance** of its manager, built with `{ broadcaster, logger, services }` (see [Services](#services)). One instance handles one trigger, as a Rails controller handles one request: `reply` knows which trigger it replies to, and two triggers handled at once never mix their replies. State that must last lives in the models' storage, never in the manager (code-quality §6).

1. `handle` builds the trigger with `Trigger.fromMessage(message, sender)`. If it does not validate, it replies `EventRejected` with its errors, logged at info level, and does not run.
2. It calls `run(event)`. `run` returns `this.reply(Event, fields)`, which builds the reply with `replyTo` set to the trigger's `eventId` and `'background'` as its sender. Replying with an event the manager does not declare raises a `ManagerError`: a bug, handled as in 3.
3. An exception a `rescues` matches gives its reply, logged at info level. Any other gives an `EventFailed` with `reason: 'INTERNAL'`, logged as an error with the exception's name and stack.
4. The reply is validated before it is returned; one that does not validate is a bug: an `EventFailed` (`'INTERNAL'`), logged as an error.

So every trigger gets a reply, and every failure the UI can explain has a reply of its own for a plain message ([SH-1](../requirements/functional-requirements.md#sh-1)). A message carrying a field the trigger does not declare makes `handle` raise an `ArgumentError`, which the event router replies to with an `EventFailed`.

`publish(event)` sends an event to every open page through `EventBroadcaster#publish` ([messaging.md](messaging.md#broadcasts)), for a manager whose work changes what other pages show.

### Services

What the background shares with every manager, read in `run` as `this.services`: a frozen object the background builds once when it starts ([background.md](background.md#services)), the same for every manager and every trigger. Ticket: [#326](https://github.com/AlbertoHdezCerezo/yoleo/issues/326).

| Service | What it is |
|---|---|
| `cloud` | A `RemarkableCloudConnection` (`src/app/utils/remarkable_cloud_connection.js`): the one connection to the reMarkable cloud account. `connectedRemarkableCloudAccount()` gives the `WebApi.Account` of the account YoLeo is connected to ([background.md](background.md#cloud-the-remarkablecloudconnection)). |
| `transfers` | The `TransferHost` ([transfer.md](transfer.md#the-transfer-host)), connecting through that same `RemarkableCloudConnection`. |

```js
async run (event) {
  const remarkableCloudAccount = await this.services.cloud.connectedRemarkableCloudAccount()   // NoAccountError, AccessLostError
  const folders = await remarkableCloudAccount.fileSystem.listFolders()
  …
}
```

A manager given none (in a spec) has `{}`. A manager that talks to the cloud rescues `NoAccountError` as its `NoAccount` reply ([DL-15](../requirements/functional-requirements.md#dl-15)), and `AccessLostError` as its view asks.

### Never logged

Logs name the manager and the events by their `toString()` (name, ids, sender), and an exception by its name and its stack without its message, which may quote a payload value. A payload value is never logged ([SE-5](../requirements/non-functional-requirements.md#se-5)).

## Finding and starting the managers

Managers are found like the components: `scripts/registries.js` writes `src/app/managers/index.js`, one namespace per area folder, at any depth, from the files ending in `_manager.js`. `downloads/start_manager.js`, which exports `StartManager`, is `Managers.Downloads.Start`, and a manager in a nested folder (`downloads/lanes/run_manager.js`) is `Managers.Downloads.Lanes.Run`; the `Initializer` finds it at any depth. Adding a manager is adding its file.

`new Initializer({ managers, router, broadcaster, logger, services }).start()`, called synchronously at the top level of the background script, by `startBackground` ([background.md](background.md)):

1. validates the definition of every `BaseManager` (the managers that run in the page are left out); two managers triggered by the same event raise a `DeclarationError` naming both;
2. registers each one with the router, `router.handle(trigger's name, (message, context) => new Manager({ broadcaster, logger, services }).handle(message, context))`, `services` frozen once (`{}` when none is given);
3. calls `router.listen()`, so the message that woke the background is not lost (code-quality §6).

Nothing is registered unless every manager is valid.

## Nothing at load time

Pages import a manager class only for `trigger`. Importing a manager, or the models it uses, does nothing at load time: no database opened, no listener registered, nothing started. The `code-reviewer` checks it, and the popup's bundle size is looked at once the first managers exist.

## Errors

| Error | When |
|---|---|
| `DeclarationError` (declarations library) | A manager's definition is wrong, or two managers share a trigger. |
| `ManagerError` | A manager replies with an event it does not declare, or does not define `run`. Replied to with an `EventFailed`. |

## Managers that run in the page

A manager is the one place for each thing YoLeo can be asked to do, but not every one needs an event. Alberto settled it on 8 Dec 2026 ([#309](https://github.com/AlbertoHdezCerezo/yoleo/issues/309)): **a manager runs in the page and is called directly, unless its work belongs in the background.** Only background managers have a trigger and replies.

| Runs in the page, called directly | Runs in the background, triggered by an event |
|---|---|
| Reading records, and writing one whose model holds every rule: list, save and delete configurations. Connecting and unpairing the account, which the page waits for. Asking the reMarkable cloud for something: the cloud's status, its folders. | Work the worker owns (start, pause, cancel a download), work that must outlive the page. |
| A plain class with a static `call(…)`, returning models or a small named result (`BatchOutcome`), and throwing the model's errors. | A `BaseManager`: `triggeredBy`, `repliesWith`, `rescues`, `run(event)` (above). |

The extension's pages and its background share an origin, so they share the same IndexedDB vault: a page reads and writes the models as the background does, with no round trip. A page manager does only short work (one read, one save, or one question to the cloud the page waits for), since the popup may close at any moment. When it has to tell other pages that something changed, it takes the page's application context and publishes through it (`context.publish(event)`, [messaging.md](messaging.md#the-contract)); Alberto decided it for the Account managers on 8 Dec 2026 ([#329](https://github.com/AlbertoHdezCerezo/yoleo/issues/329)).

```js
// src/app/managers/configurations/save_manager.js
export class SaveManager {
  static async call ({ id, ...values }) {
    const configuration = id == null ? new DownloadConfiguration(values) : await changed(id, values)
    await configuration.save()
    return configuration                  // saved when its errors are empty
  }
}

// a Configurations view
const configuration = await Managers.Configurations.Save.call(values)
if (configuration.errors.length > 0) this.errorsValue = configuration.errors.map(error => error.toObject())
```

Both kinds live in `src/app/managers/<area>/` and are found the same way (`Managers.Configurations.Save`). The `Initializer` registers only the `BaseManager`s.

**A batch** (several ids at once) goes item by item and never stops at a failure ([SH-5](../requirements/functional-requirements.md#sh-5)). It returns a `BatchOutcome` (`src/lib/managers/batch_outcome.js`): `succeeded`, the ids done, and `failed`, a `BatchFailure { id, reason }` for each other one, its reason one of the manager's own constants.

### The Configurations managers

The first page managers, behind the Configurations view ([UC36](../requirements/use-cases.md#uc36)–[UC40](../requirements/use-cases.md#uc40)). Each finds, changes and saves a `DownloadConfiguration` ([models.md](models.md#downloadconfiguration)), which holds every rule.

| Manager | Called with | Returns |
|---|---|---|
| `Configurations.List.call()` | nothing | The default first, created if needed ([CO-1](../requirements/functional-requirements.md#co-1)), then the websites' by name (`DownloadConfiguration.sites()`). |
| `Configurations.Save.call(values)` | `kind`, `site`, `folderPath`, `sizeLimit`, `acceptedFormats`; the `id` of one that exists | The configuration: saved when its `errors` are empty; nothing is saved otherwise. |
| `Configurations.Delete.call(ids)` | the ids | A `BatchOutcome`; each failure's reason is `DEFAULT_REASON` (the default is never deleted) or `NOT_FOUND_REASON`. |

- **Saving.** Without an `id`, the configuration is built as given; the model refuses a second default (`isTheOnlyDefault`). With one, the stored configuration is found and only its `site`, `folderPath`, `sizeLimit` and `acceptedFormats` change: its `kind` never does. A website that has a configuration already breaks `siteIsUnique` on `site`, so the view can offer to edit it (UC37). An `id` with no configuration raises the storage library's `RecordNotFoundError`: the view's list was out of date.
- **Not yet.** Creating the default when the background starts, so a page and the background never both create one on first use.

Website names and folder paths are the user's: never in a log line or an error message ([SE-5](../requirements/non-functional-requirements.md#se-5)).

### The Notices managers

Behind the Notices view ([UC51](../requirements/use-cases.md#uc51) – [UC54](../requirements/use-cases.md#uc54), [UC65](../requirements/use-cases.md#uc65), [UC66](../requirements/use-cases.md#uc66)). Each reads or writes `Notice`s ([models.md](models.md#notice)) in the page. **Notices have no events but one** (Alberto, 8 Dec 2026): events are for what happens in the background, and listing, marking and removing a notice is not. The background records a notice as work ends, and saving it publishes the model's own event, `Notice.Events.NoticeCreated` ([models.md](models.md#events)), so the open pages show it on top. A change made in one page reaches another page when it lists the notices again.

| Manager | Called with | Returns |
|---|---|---|
| `Notices.List.call()` | nothing | Every `Notice`, newest first (`Notice.newestFirst()`). |
| `Notices.MarkRead.call(ids)` | the ids | A `BatchOutcome`; a failure's reason is `NOT_FOUND_REASON`, a notice another page removed. |
| `Notices.MarkAllRead.call()` | nothing | A `BatchOutcome` with the ids of the notices that were unread. |
| `Notices.Delete.call(ids)` | the ids | A `BatchOutcome`, as MarkRead. |
| `Notices.Clear.call()` | nothing | A `BatchOutcome` with the ids of every notice there was. The view asks first ([SH-4](../requirements/functional-requirements.md#sh-4)). |

The batches go through `eachNotice(ids, work)` (`src/app/managers/notices/each_notice.js`): in turn, so the writes never race, and a notice that is gone never stops the others ([SH-5](../requirements/functional-requirements.md#sh-5)). A notice's title and message may hold a document's name: never logged ([SE-5](../requirements/non-functional-requirements.md#se-5)).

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

**Why it runs in the page.** The popup, the side panel and the Manager are extension pages, so they may use `tabs` and `scripting` themselves, with the access the reader's click gave (`activeTab`). Scanning is short and holds no token, so no background and no event are needed ("Managers that run in the page", above). The page can also ask the browser which tab it is, which the background cannot.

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
| `Cloud.ConnectivityCheck.call()` | nothing | The cloud's state, one of `CloudStatusChanged`'s `CONNECTED`, `NOT_CONNECTED` or `NO_ACCESS` (`checking` is the shell's own, while it waits). |
| `Folders.List.call({ parentId })` | a folder's id, or nothing (`null`) for the top level | The `TreeFolder`s in it, by name. |

**Cloud.ConnectivityCheck**, behind the cloud's status the app shell shows when a page opens and checks again when it is pressed ([UC45](../requirements/use-cases.md#uc45), [PE-1](../requirements/non-functional-requirements.md#pe-1)). It calls the connection's `checkConnectivity()`, which connects, validates the account and checks it ([background.md](background.md#cloud-the-remarkablecloudconnection)):

| What happens | The state |
|---|---|
| The check passes | `connected` |
| `NoAccountError`, or `AccessLostError` (recorded on the account by the `RemarkableCloudConnection`, [PA-5](../requirements/functional-requirements.md#pa-5); the pages and the background share the vault) | `noAccess` |
| `NetworkError` | `notConnected` |

Any other error (a `ProtocolError`, [SH-8](../requirements/functional-requirements.md#sh-8), or a bug) is thrown; the shell shows it as not connected. It publishes nothing: the other open pages learn of a change from the Account managers' `CloudStatusChanged` ([#329](https://github.com/AlbertoHdezCerezo/yoleo/issues/329)), and each page checks for itself when it opens.

**Folders.List**, behind the folder picker ([DL-5](../requirements/functional-requirements.md#dl-5), [UC7](../requirements/use-cases.md#uc7)). The cloud lists every folder at once (`listFolders()`, which leaves out the trash) and knows only each one's parent, so the picker asks for one level at a time, as it opens it. The account's `fileSystem.folderTree()`, a `FolderTree` ([remarkable-cloud.md](remarkable-cloud.md#file-system)), gives the folders in `parentId`, sorted by name, each a `TreeFolder` with `PickerFolder`'s fields but its children ([#207](https://github.com/AlbertoHdezCerezo/yoleo/issues/207)): `id`, `name`, `path` from its ancestors (`/Books/Novels`) and `hasChildren`, whether any folder is in it. An id no folder has gives none. It throws `NoAccountError` with no account ([DL-15](../requirements/functional-requirements.md#dl-15)), and the cloud's `AccessLostError` or `NetworkError` when it cannot be read: the picker says "Folders can't be listed right now."

**A folder just created.** The page's connection is not the background's, so it does not know the folders the send stage has just created until the cloud lists them, which can take minutes ([remarkable-cloud.md](remarkable-cloud.md#file-system), [#292](https://github.com/AlbertoHdezCerezo/yoleo/issues/292)): for that while, the picker does not show such a folder. The memory cannot move to the vault, as folder names are never stored ([SE-8](../requirements/non-functional-requirements.md#se-8)).

Folder names and paths are the user's: never logged ([SE-5](../requirements/non-functional-requirements.md#se-5)) nor stored (SE-8). The picker lists them each time; nothing is cached.

## Not yet

The managers and events of each area; the other background services (the worker, `services.worker`, [#205](https://github.com/AlbertoHdezCerezo/yoleo/issues/205); recovery, [#206](https://github.com/AlbertoHdezCerezo/yoleo/issues/206)) and their start-up in the background entry point ([background.md](background.md)); each page providing its `MessageClient` as its application context ([messaging.md](messaging.md#application-context)); the restricted list of what page scripts may trigger, with the widget.
