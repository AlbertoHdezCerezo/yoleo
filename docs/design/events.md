# Events

How YoLeo's pages and its background talk to each other: the `BaseEvent` base class, the declarations an event uses to say what it carries, how it validates itself and crosses the browser, how one event replies to another, and the two replies every event can get, `EventRejected` and `EventFailed`. Ticket: [#156](https://github.com/AlbertoHdezCerezo/yoleo/issues/156).

## Events in YoLeo

Pages (the popup, the side panel) and the background only ever talk through events ([PE-1](../requirements/non-functional-requirements.md#pe-1), [DL-12](../requirements/functional-requirements.md#dl-12)). Each event is a **declared class** with a name and payload fields, so the contract between them reads in one place: what a page may send, what may come back, and what each payload holds ([technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) › C4 model, consolidated for level 4 › "Level 4 · message contract", revised on 5 and 6 Dec 2026).

There are **only events**. A reply is an ordinary event that names the event it replies to, by id: see [Replies](#replies).

- **Read-only.** An event says what happened; it does not change. Each field is a getter with no setter, and the instance is frozen, so an event class declares no instance fields of its own.
- **Validated on both sides.** Both sides build events from the same declaration, so a malformed event is caught where it is built and again where it arrives.
- **The context is YoLeo's.** An event's id, the event it replies to, who sent it and when are set by YoLeo, never taken from the payload.

```
src/lib/events/
  index.js                         re-exports BaseEvent, EventRejected, EventFailed and the errors
  base_event.js                    BaseEvent: the context, validate, errors, payload, toMessage, fromMessage, toString
  definition.js                    EventDefinition: the name, the fields and the validations
  mixins/event_definition_dsl.js   EventDefinitionDsl: named, field, validates
  event_rejected.js                EventRejected: the reply to an event that did not validate
  event_failed.js                  EventFailed: the reply when something went wrong in YoLeo
  errors.js                        EventError and ArgumentError
```

Sending and subscribing are not here: the messaging transport ([messaging.md](messaging.md), [#130](https://github.com/AlbertoHdezCerezo/yoleo/issues/130)) carries events, and the managers ([managers.md](managers.md)) are built on them.

## An event, start to finish

```js
import { BaseEvent } from '../lib/events/index.js'

export class DownloadChanged extends BaseEvent {
  static {
    this.named('download.changed')
    this.field('id', String, { required: true })
    this.field('status', String, { required: true, in: DOWNLOAD_STATUSES })
    this.field('percent', Number)
    this.validates('percentOnlyWhileRunning')
  }

  percentOnlyWhileRunning (errors) {
    if (this.percent !== null && !this.status?.startsWith('running:')) errors.add('percent', 'percentOnlyWhileRunning')
  }
}

const event = new DownloadChanged({ id: 'd1', status: 'running:fetch', percent: 50 }, { sender: 'background' })
event.status      // 'running:fetch' (read-only)
event.eventId     // 'e7c1…', its own id, set when built
event.validate()  // true
event.toMessage() // { kind: 'event', name: 'download.changed', eventId: 'e7c1…', replyTo: null, sender: 'background', sentAt: '…', payload: { … } }

DownloadChanged.fromMessage(message, sender) // rebuilt and validated on the other side
```

## The declarations

In the event's `static {}` block, built like every declared class in YoLeo on the declarations library ([declarations.md](declarations.md)): `EventDefinitionDsl`, which `BaseEvent` extends itself with, writes into the class's `EventDefinition`, which holds the shared `FieldDeclaration`s and `Validations` ([declarations.md](declarations.md#fields-and-validations)). The declarations read as a model's (see [models.md](models.md#the-declarations)):

| Declaration | What it does |
|---|---|
| `this.named(name)` | The name pages and managers subscribe to (`'download.changed'`). Required, and unique across YoLeo. |
| `this.field(name, type, { required, default, in, normalize })` | A payload field, read as `event.<name>`. The same types and options as a model attribute, through the declarations library's `FieldDeclaration`: `String`, `Number`, `Boolean`, `Array` or `Object`, a `default` (a value or a function), `in` for the allowed values, and `normalize`, applied to the value the event is built with. |
| `this.validates(...names)` | From the declarations library's `ValidationsDsl`. Validations of the event's own, each an instance method that reports the rules the event breaks into the `ValidationErrors` it is given, `errors.add(field, rule)`; `field` is `null` for an error about the whole event. |

**Inheritance.** Each class's definition (`Event.definition`, an `EventDefinition`) starts as a copy of its parent's, so a subclass adds fields and rules without changing its parent. A subclass declares a name of its own: names are unique.

**The definition is validated once,** the first time the event is used, and then claims the event's name. A wrong declaration raises the declarations library's `DeclarationError`, whose `owner` names the event:

- `named` missing, or a name another event already uses;
- a field declared twice;
- a type outside the list, or a `default` outside `in`;
- a validation with no method of its name;
- a field named like a context field: `eventId`, `replyTo`, `sender` or `sentAt`.

## An event instance

`new Event(fields, { eventId, replyTo, sender, sentAt })` sets each declared field from `fields`, its default otherwise, then freezes the event. A key the event does not declare raises an `ArgumentError` naming the event and the key.

The **context** is the second argument, set by YoLeo:

| Context | What it is |
|---|---|
| `eventId` | The event's own id; a fresh one (`crypto.randomUUID()`) by default. |
| `replyTo` | The `eventId` of the event it replies to, or `null` (the default). |
| `sender` | Where it was sent from: `'popup'`, `'sidePanel'`, `'manager'` or `'background'`. |
| `sentAt` | When it was sent, an ISO 8601 time; now, by default. |

The event's id is `eventId`, not `id`, so a payload keeps `id` for what it describes (a download's id).

`validate()` fills `errors` and returns whether it is empty, as a model's: each field's built-in rules in declared order (`required`, `type`, `in`), then the event's own validations in declared order; one about a field that may be blank guards it itself. Each error is the declarations library's `ValidationError`, naming the `field` and the `rule`.

`payload` is the declared fields as a plain object.

## Replies

A reply is an event whose `replyTo` is the `eventId` of the event it replies to. A page sends an event and waits for the one whose `replyTo` matches it; the logs and the UI follow an exchange by its ids.

```js
const start = new StartDownload({ link }, { sender: 'popup' })
const started = new DownloadStarted({ download }, { replyTo: start.eventId, sender: 'manager' })
```

Two replies come with the library, because any event can get them:

| Event | Name | Fields | When |
|---|---|---|---|
| `EventRejected` | `'event.rejected'` | `validationErrors`: a list of at least one `ValidationError` (rule `listsBrokenRules`) | The event it replies to did not validate. |
| `EventFailed` | `'event.failed'` | `reason`: required, `'INTERNAL'` (`INTERNAL_REASON`) or `'NO_REPLY'` (`NO_REPLY_REASON`) | Something went wrong in YoLeo itself, or no reply came (see [messaging.md](messaging.md#the-replies-every-event-can-get)). |

Both always reply to an event: without `replyTo` they break their rule `repliesToAnEvent`.

```js
if (!start.validate()) {
  return new EventRejected({ validationErrors: start.errors }, { replyTo: start.eventId, sender: 'manager' })
}
```

`EventRejected`'s `validationErrors` are read as `ValidationError`s, the same class a model's or an event's `errors` holds. They may be given as `ValidationError`s (an event's `errors`) or as what their `toObject()` returned; `payload` and `toMessage()` hold them as plain data (`{ field, rule }`), since an error's own fields do not survive a structured clone, and `fromMessage` builds them back with `ValidationError.fromObject()`. The field is not named `errors`: `rejected.errors` stays the reply's own `validate()` result.

## Subscribing: take the event

A subscriber is handed the event, never a destructured payload, and reads what it needs from it, as a model's events let it read the model (`event.download`):

```js
Download.Events.DownloadUpdated.subscribe(context, (event) => this.show(event.download))
```

The event keeps its context (`eventId`, `sender`, `sentAt`) and its getters together, and a handler's signature does not change when the payload does. How a model declares the events of its own writes is in [models.md](models.md#events).

## Crossing the browser

`toMessage()` returns the plain data that crosses the browser (structured clone):

```js
{ kind: 'event', name: 'download.changed', eventId: 'e2', replyTo: 'e1', sender: 'background', sentAt: '2026-12-05T10:00:00.000Z', payload: { … } }
```

`Event.fromMessage(message, sender)` builds the event back on the other side, keeping its `eventId` and `replyTo`, and validates it, so the receiver reads `errors` before acting. Its `sender` is given by the receiving side from the browser's own sender information, never read from the message: a page cannot claim to be the background. A message whose values break the declaration becomes an event whose `validate()` is `false`; a message for another event's name, or with a field the event does not carry, raises an `ArgumentError`.

## Never logged

The payload may hold the user's links, document names and, for some events, the account's details: it is never logged ([SE-5](../requirements/non-functional-requirements.md#se-5)). `toString()` gives a short line for logs with the event's name, its `eventId`, its `replyTo` and its `sender`, and nothing else. A `ValidationError` names the field and the rule, never the value.

## Errors

`src/lib/events/errors.js` has the library's errors, all extending `EventError`. A wrong declaration raises the declarations library's `DeclarationError`, and a broken rule is its `ValidationError`, as for every declared class.

| Error | When |
|---|---|
| `DeclarationError` (declarations library) | An event's definition is wrong; raised the first time it is used. |
| `ArgumentError` | A caller passes an event a field it does not carry, or `fromMessage` a message for another event. |
| `ValidationError` (declarations library) | A field breaks a rule; kept in `errors` by `validate()`, never thrown. |

## Not yet

Sending and subscribing, and matching replies to the events waiting for them, are described in [messaging.md](messaging.md). Managers, which are triggered by an event and declare the events they may reply with, are described in [managers.md](managers.md). Still to come: the events of each area, written with the managers that use them in `src/app/events/<area>/`.
