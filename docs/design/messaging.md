# Messaging

How events ([events.md](events.md)) travel between YoLeo's pages (the popup, the side panel, the Manager) and its background. Ticket: [#130](https://github.com/AlbertoHdezCerezo/yoleo/issues/130).

There are two kinds of traffic, and both carry `BaseEvent`s:

- **An event and its reply.** A page sends an event to the background and gets back the one event that replies to it (its `replyTo` is the sent event's `eventId`), as the result of its call. Only the page that sent it receives the reply.
- **Broadcasts.** The background publishes an event (a download changed) and every open page subscribed to its class receives it ([DL-12](../requirements/functional-requirements.md#dl-12)). A page publishes one too, through its `MessageClient`, when a page manager's work changes what the other pages show (the cloud's state, [#329](https://github.com/AlbertoHdezCerezo/yoleo/issues/329)).

```
src/lib/messaging/
  index.js               re-exports MessageClient, EventRouter, EventBroadcaster and MessagingError
  message_client.js      MessageClient: send, subscribe, publish (page side)
  event_router.js        EventRouter: handle, listen (background)
  event_broadcaster.js   EventBroadcaster: publish, sender (background)
  sender.js              Sender: whether a message comes from YoLeo, and from which of its pages
  errors.js              MessagingError
```

Each class takes the browser's `runtime` as an argument, so tests pass a fake one (`test/support/browser/fake_runtime.js`), and a `Logger`.

## An event and its reply

```js
// page (inside the application context)
const client = new MessageClient({ runtime: browser.runtime, sender: 'popup', logger })
const reply = await client.send(new StartDownload({ link }, { sender: 'popup' }), [DownloadStarted, NoAccount])
reply instanceof DownloadStarted   // or NoAccount, EventRejected, EventFailed
reply.replyTo                      // the sent event's eventId

// background
const router = new EventRouter({ runtime: browser.runtime, logger })
router.handle('downloads.start', async (message, { sender }) => replyEvent)   // the initialiser registers the managers (managers.md)
router.listen()   // at the top level of the background script, synchronously
```

**`MessageClient#sender`** is the page the client runs in, the sender of the events it sends; a manager's `trigger` builds its event with it ([managers.md](managers.md#triggering-on-a-page)).

**`MessageClient#send(event, replies)`** resolves with the reply event. `replies` lists the classes the reply may be; `EventRejected` and `EventFailed` always may. It never rejects, so a button the UI disabled always comes back ([PE-1](../requirements/non-functional-requirements.md#pe-1)):

| What happens | The reply |
|---|---|
| The event does not validate | An `EventRejected` with its `validationErrors`, at once; nothing is sent. |
| The background replies with one of `replies` | That class's instance, rebuilt with `fromMessage` and validated, its `replyTo` the event's `eventId`. |
| The channel closes (the background stopped), no background receives it, or no reply comes within `timeoutMs` (a minute) | An `EventFailed`, `reason: 'NO_REPLY'`, logged as a warning. |
| The reply has another name, does not validate, or replies to another event | An `EventFailed`, `reason: 'INTERNAL'`, logged as an error. |

The `EventFailed`s and `EventRejected`s the client builds itself reply to the event and have the page as their `sender`.

**`EventRouter#handle(name, handler)`** registers one handler per event name; a second one for the same name raises a `MessagingError`. The handler gets the message and `{ sender }`, the page that sent it, builds the event with `Event.fromMessage(message, sender)` and returns the reply event.

**`EventRouter#listen()`** adds the `runtime.onMessage` listener. For each message:

1. A message whose `kind` is not `'event'` (the transfer host's, for instance) is left to other listeners.
2. A message that is not from one of YoLeo's pages, or whose name has no handler, is replied to with an `EventFailed` (`'INTERNAL'`) and logged as a warning.
3. Otherwise its handler runs. A handler that throws, rejects, or returns anything but a valid event replying to this one is a bug: it is logged as an error and replied to with an `EventFailed` (`'INTERNAL'`), so the page never waits forever.

## Broadcasts

```js
// background
const broadcaster = new EventBroadcaster({ runtime: browser.runtime, logger })
await broadcaster.publish(new DownloadChanged({ id, status }, { sender: 'background' }))

// page
const unsubscribe = client.subscribe(DownloadChanged, (event) => { … })   // event: a DownloadChanged
```

**`EventBroadcaster#publish(event)`** validates the event and sends it to every open page. An invalid event, or one with a `replyTo` (a reply is never broadcast), raises a `MessagingError`: a bug in the publisher. It resolves once the browser has taken the event; with no page open the browser rejects the send, which is normal: it is logged at debug level and `publish` still resolves. Its `sender` is `'background'`: the background hands the broadcaster to `BaseModel.usePublisher`, which publishes the models' events through it ([models.md](models.md#events)).

**`MessageClient#subscribe(Event, handler)`** calls `handler` with each event of `Event`'s the page receives, rebuilt with `fromMessage` and validated, and returns the function that ends the subscription. A view ends its subscriptions, made through its page's application context, when its component disconnects. Messages of other names, replies (`replyTo` set), events that do not validate and messages from outside YoLeo are ignored.

## Why `sendMessage`, and no port

- **An event and its reply:** the page calls `runtime.sendMessage(event.toMessage())`. The router's listener returns `true`, which keeps the channel open, and calls `sendResponse(reply.toMessage())` when the handler is done, so the page's call resolves with the reply. This works the same in Chrome and Firefox, with no polyfill.
- **Broadcast:** the background calls `runtime.sendMessage(event.toMessage())`, and every open extension page's `onMessage` receives it.

A long-lived port would break each time the browser stops the background (after 30 s idle), so every page would have to notice and reconnect. `sendMessage` needs no connection and wakes the background for an event. That is also why `listen()` must be called synchronously at the top level of the background script: the browser wakes the background only for listeners added there.

A page's listeners never return `true` and never call `sendResponse`: an event one page sends also reaches the other open pages, and only the background may reply to it.

## Who sent it

The sender is read from the browser's own information about it (`onMessage`'s second argument), never from the message (`Sender`, in `sender.js`):

- **YoLeo** is a document of this extension: its `id` is this extension's and its `url` is inside the extension. A content script shares the extension's `id` but runs inside a web page, so its `url` is the web page's: it is not YoLeo.
- **A YoLeo page** is YoLeo, at one of the pages' paths in the built extension: `action/index.html` (`'popup'`), `sidebar/index.html` (`'sidePanel'`) or `options/index.html` (`'manager'`). Extension.js names each page's folder after its manifest key, not after its source file (`src/app/initializers/popup.html`, `side_panel.html`, `manager.html`).

The router accepts events only from YoLeo's pages (code-quality §6); content scripts will get their own restricted list with the widget. A page accepts broadcasts only from YoLeo. A reply is from `'background'`: only the background replies, and `sendResponse` carries no sender of its own.

## The replies every event can get

`EventRejected` and `EventFailed` come with the events library ([events.md](events.md#replies)). `EventFailed`'s `reason` is one of:

| Reason | Constant | When |
|---|---|---|
| `'INTERNAL'` | `INTERNAL_REASON` | A bug in YoLeo: no handler, a sender that is not a YoLeo page, a handler that failed, a reply that is not valid. |
| `'NO_REPLY'` | `NO_REPLY_REASON` | No reply came: the background stopped, or did not reply in time. |

## Never logged

Logs name an event by its `toString()` (its name, its ids, its sender) or, before the router has built it, by its name and `eventId`. The payload is never logged, and neither is an error's message, which may quote it: only the error's name ([SE-5](../requirements/non-functional-requirements.md#se-5)).

## Application context

A view never builds a `MessageClient`: it gets its page's **application context**, the one way views talk to the background ([technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) › C4 model, consolidated for level 4 › "Level 4 · application context"). It is for the **background managers**, and for a page manager that tells the other pages what changed (the Account managers): a page manager is called directly and reads the vault ([managers.md](managers.md#managers-that-run-in-the-page)). Ticket: [#281](https://github.com/AlbertoHdezCerezo/yoleo/issues/281).

```
src/app/context/
  provided_context.js                provideContext(element, context), contextOf(element)
  errors.js                          ContextError
  mock/
    mock_application_context.js      MockApplicationContext
    mock_script.js                   MockScript and MockStep: timed broadcasts
    mock_fixtures.js                 MockFixtures and DownloadFixture: the sample models
    mock_vault.js                    MockVault: a story's own seeded vault
    downloads_answers.js             DownloadsAnswers: Downloads.Preview and Downloads.Start, from the fixtures and the vault
```

### The contract

A context is anything with:

| Member | What it does |
|---|---|
| `sender` | The page: `'popup'`, `'sidePanel'` or `'manager'`. `BaseManager.trigger` builds its event with it. |
| `send(event, replies)` | Resolves with the reply, an instance of one of `replies`, `EventRejected` or `EventFailed`, whose `replyTo` is the event's `eventId`. Never rejects ([PE-1](../requirements/non-functional-requirements.md#pe-1)). |
| `subscribe(EventClass, handler)` | Calls `handler` with each broadcast of that class, from the background or another page; returns the function that ends the subscription. |
| `publish(event)` | Broadcasts the event to the other open pages, as `EventBroadcaster#publish`: for a page manager whose work changes what they show ([#329](https://github.com/AlbertoHdezCerezo/yoleo/issues/329)). The page itself does not receive it. |

`MessageClient` has all four, so a page's `MessageClient` is its application context as it is. Views use them through the event and manager classes, only ever with events:

```js
// a page (src/app/initializers/start_page.js, docs/design/pages.md)
provideContext(document.body, new MessageClient({ runtime: extensionApi().runtime, sender: 'popup', logger }))
register(Application.start(), Components)

// a view
connect () {
  this.#context = contextOf(this.element)
  this.#unsubscribe = DownloadChanged.subscribe(this.#context, (event) => this.#show(event.download))
}
disconnect () { this.#unsubscribe() }
async requestStart () {
  const reply = await Managers.Downloads.Start.trigger(this.#context, { link: this.linkValue })
  // one of the events it repliesWith, EventRejected (its validationErrors) or EventFailed ('INTERNAL' or 'NO_REPLY')
}
async load () {
  this.configurations = await Managers.Configurations.List.call()   // a page manager: no context
}
```

`BaseEvent.subscribe(context, handler)` is the twin of `BaseManager.trigger`: it returns `context.subscribe(this, handler)`.

### The lookup

**`provideContext(element, context)`** ties a context to an element. **`contextOf(element)`** returns the context of the nearest element, the element itself included, that has one; with none up to the root it raises a `ContextError`, since a page or a story that forgot to provide one is a bug. It is a lookup by element, not a global, so a Storybook docs page that shows several stories at once gives each its own context.

- **The extension:** each page provides its `MessageClient` to its `body` before registering the components (`startPage`, [pages.md](pages.md#the-pages)). A background manager with no `run` yet replies `EventFailed` (`'INTERNAL'`), and the view shows its failure or empty state.
- **Storybook and the specs** use the mock context and a seeded vault, below. No extension page does.

### The mock context

A **`MockApplicationContext`** answers the background managers' triggers itself, in memory, and broadcasts what it is given. It starts with no answers: each view ticket sets the ones its stories need, with its area's events.

| Member | What it does |
|---|---|
| `new MockApplicationContext({ sender, replyDelayMs })` | `replyDelayMs`: how long a reply takes, 250 ms unless given (0 in specs), so views show their pending state. |
| `sender` | The page. |
| `send(event, replies)` | As `MessageClient#send`. An event that does not validate gets an `EventRejected` at once, and runs no answer. Otherwise its answer runs after `replyDelayMs`, and its reply crosses as a message (`toMessage()`, a structured clone, `fromMessage(…, 'background')`), so a view never holds a reference into what the answer built. No answer, an answer that throws or rejects, or a reply that is not one of `replies`, does not validate, replies to another event or cannot cross as a message: an `EventFailed` (`'INTERNAL'`). |
| `subscribe(EventClass, handler)` | Calls `handler` with a copy of each event of that class the context publishes. |
| `publish(event)` | Broadcasts it, as `EventBroadcaster#publish`: one that does not validate, or is a reply, raises a `MessagingError`. |
| `answer(TriggerClass, (event) => reply)` | Sets, or replaces, the answer to a trigger. The answer may be `async`, to read the vault. |
| `replyTo(event, ReplyClass, fields)` | Builds the reply to `event`, from `'background'`. A reply that carries a record carries its model's `toObject()`. |
| `play(script)` | Publishes a `MockScript`'s steps one after the other, each `afterMs` after the one before; a script an answer plays starts once its reply has been delivered. |
| `stop()` | Cancels every step still to come. |

An answer reads the models as the real manager would, from the story's vault (`await Download.find(id)`), so what a page manager returns and what a background reply carries agree.

### The fixtures and the vault

Page managers read the models straight from IndexedDB, so each story gets a **vault** of its own: `MockVault.open({ fixtures })` opens a database with a fresh name and the extension's stores (`DATABASE_STORES`), sets it with `BaseModel.useDatabase`, and saves the fixtures in it through the models' `save()`. `vault.delete()` deletes it.

`MockFixtures.sample()` builds the models, in memory, with a getter and a setter for each, so a story can change what is seeded. No fixture holds a token, a cookie or a pairing code ([SE-5](../requirements/non-functional-requirements.md#se-5)); websites use `.example`, and the account has no e-mail address ([SE-8](../requirements/non-functional-requirements.md#se-8)).

| Fixture | What |
|---|---|
| `downloads` | A `DownloadFixture` (a `Download` and its `Attempt`s) in each state of `StateLabel.downloadStates`, newest first: `reading` at 40 %, `failed` with `TOO_LARGE`, `onYourRemarkable` with its reMarkable document. Each attempt points at its download, the account and the default configuration. |
| `account` | A connected `Account` (`reader@example.com`). `MockFixtures.accessLostAccount()` is the one whose access was lost ([PA-5](../requirements/functional-requirements.md#pa-5)); `null` gives the "no account" case. |
| `configurations` | The default `DownloadConfiguration`, then two websites', by name. |
| `notices` | A `Notice` of each kind, newest first, the first four unread. |
| `pageLinks` | The `DocumentLink`s on the sample page (three arXiv links), what `Pages.Scan` gives. Never stored ([SE-8](../requirements/non-functional-requirements.md#se-8)). |
| `previews` | The `DownloadPreviewed` records, by URL (`SampleLinks`): one ready, one for each check, one with several, one with long texts. Never stored. |
| `folders` | The cloud's `BaseApi.Folder`s, some nested, what `Folders.List` lists through a `FolderTree`. Never stored. |

### In Storybook

`.storybook/application_context.js`, wired in `.storybook/preview.js`:

- **`loadApplicationContext`**, a loader, runs before each story renders: it builds `MockFixtures.sample()`, lets the story change it, opens the story's vault with it, then builds its `MockApplicationContext`. Both are in the story's `loaded`.
- **`applicationContext`**, a decorator, wraps the story in an element (`display: contents`, so the layout is unchanged) that the context is provided to.
- **`cleanUpApplicationContext`**, a `beforeEach`, stops the context's scripts, gives the page managers their own `call` back and deletes the vault once the story is gone.

A story changes them through `parameters.applicationContext`: `sender` (`'popup'` unless given), `seed(fixtures)`, to change what is seeded, `setUp(context)`, to set answers or play a script, and `calls()`, for the page managers that reach what Storybook has not: the browser's tabs (`Pages.Scan`) or the reMarkable cloud (`Folders.List`). `calls` gives a `Map` from the manager to what its `call` does in the story; `StoryCalls` replaces each one's `call` while the story shows, as the specs do with `jest.spyOn`, and puts it back after, unless a story loaded since replaced it again. Page managers that read the vault need none.

```js
export const AccessLost = {
  parameters: {
    applicationContext: {
      seed: (fixtures) => { fixtures.account = MockFixtures.accessLostAccount() },
      setUp: (context) => context.answer(CheckConnectivity, (event) => context.replyTo(event, ConnectivityChecked, { state: 'noAccess' }))
    }
  }
}

export const NoneFound = {
  parameters: {
    applicationContext: {
      calls: () => new Map([[Managers.Pages.Scan, async () => []]]),
      setUp: (context) => new DownloadsAnswers({ context, previews: MockFixtures.sample().previews }).register()
    }
  }
}
```

`BaseModel.useDatabase` sets one vault for the whole page, so on a docs page that renders several stories at once, page managers read the vault of the story loaded last. A Controls change loads the story again: a new vault, seeded afresh, so what was done in the story is reset. A vault is deleted when its story is left, not when the preview reloads, so a reload leaves a `yoleo-story-…` database behind in Storybook's origin.

## Not yet

The events each area sends, and the mock answers of the sections other than New download (`DownloadsAnswers`); page scripts' restricted list, with the widget, whose content script will send its events as `'widget'` ([#335](https://github.com/AlbertoHdezCerezo/yoleo/issues/335)): until then the router answers any message that is not from a YoLeo page with `EventFailed` (`'INTERNAL'`).
