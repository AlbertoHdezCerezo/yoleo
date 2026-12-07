# Messaging

How events ([events.md](events.md)) travel between YoLeo's pages (the popup, the side panel, the Manager) and its background. Ticket: [#130](https://github.com/AlbertoHdezCerezo/yoleo/issues/130).

There are two kinds of traffic, and both carry `BaseEvent`s:

- **An event and its reply.** A page sends an event to the background and gets back the one event that replies to it (its `replyTo` is the sent event's `eventId`), as the result of its call. Only the page that sent it receives the reply.
- **Broadcasts.** The background publishes an event (a download changed) and every open page subscribed to its class receives it ([DL-12](../requirements/functional-requirements.md#dl-12)).

```
src/lib/messaging/
  index.js               re-exports MessageClient, EventRouter, EventBroadcaster, Sender and MessagingError
  message_client.js      MessageClient: send, subscribe (page side)
  event_router.js        EventRouter: handle, listen (background)
  event_broadcaster.js   EventBroadcaster: publish (background)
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

**`EventBroadcaster#publish(event)`** validates the event and sends it to every open page. An invalid event, or one with a `replyTo` (a reply is never broadcast), raises a `MessagingError`: a bug in the publisher. It resolves once the browser has taken the event; with no page open the browser rejects the send, which is normal: it is logged at debug level and `publish` still resolves.

**`MessageClient#subscribe(Event, handler)`** calls `handler` with each event of `Event`'s the page receives, rebuilt with `fromMessage` and validated, and returns the function that ends the subscription. The application context ends its subscriptions when its component disconnects. Messages of other names, replies (`replyTo` set), events that do not validate and messages from outside YoLeo are ignored.

## Why `sendMessage`, and no port

- **An event and its reply:** the page calls `runtime.sendMessage(event.toMessage())`. The router's listener returns `true`, which keeps the channel open, and calls `sendResponse(reply.toMessage())` when the handler is done, so the page's call resolves with the reply. This works the same in Chrome and Firefox, with no polyfill.
- **Broadcast:** the background calls `runtime.sendMessage(event.toMessage())`, and every open extension page's `onMessage` receives it.

A long-lived port would break each time the browser stops the background (after 30 s idle), so every page would have to notice and reconnect. `sendMessage` needs no connection and wakes the background for an event. That is also why `listen()` must be called synchronously at the top level of the background script: the browser wakes the background only for listeners added there.

A page's listeners never return `true` and never call `sendResponse`: an event one page sends also reaches the other open pages, and only the background may reply to it.

## Who sent it

The sender is read from the browser's own information about it (`onMessage`'s second argument), never from the message (`Sender`, in `sender.js`):

- **YoLeo** is a document of this extension: its `id` is this extension's and its `url` is inside the extension. A content script shares the extension's `id` but runs inside a web page, so its `url` is the web page's: it is not YoLeo.
- **A YoLeo page** is YoLeo, at one of the pages' paths: `popup/index.html` (`'popup'`), `side_panel/index.html` (`'sidePanel'`) or `manager/index.html` (`'manager'`).

The router accepts events only from YoLeo's pages (code-quality §6); content scripts will get their own restricted list with the widget. A page accepts broadcasts only from YoLeo. A reply is from `'background'`: only the background replies, and `sendResponse` carries no sender of its own.

## The replies every event can get

`EventRejected` and `EventFailed` come with the events library ([events.md](events.md#replies)). `EventFailed`'s `reason` is one of:

| Reason | Constant | When |
|---|---|---|
| `'INTERNAL'` | `INTERNAL_REASON` | A bug in YoLeo: no handler, a sender that is not a YoLeo page, a handler that failed, a reply that is not valid. |
| `'NO_REPLY'` | `NO_REPLY_REASON` | No reply came: the background stopped, or did not reply in time. |

## Never logged

Logs name an event by its `toString()` (its name, its ids, its sender) or, before the router has built it, by its name and `eventId`. The payload is never logged, and neither is an error's message, which may quote it: only the error's name ([SE-5](../requirements/non-functional-requirements.md#se-5)).

## Not yet

The events each area sends; page scripts' restricted list, with the widget; the application context itself, which holds a page's `MessageClient` (Extension skeleton); the side panel and Manager pages, whose paths `sender.js` names ahead of them.
