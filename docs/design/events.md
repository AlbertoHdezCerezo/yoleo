# Events

How YoLeo's pages and its background talk to each other: the `BaseEvent` base class, the declarations an event uses to say what it carries, how it validates itself and crosses the browser, and `BaseAnswer`, the event a manager answers its trigger with. Ticket: [#156](https://github.com/AlbertoHdezCerezo/yoleo/issues/156).

## Events in YoLeo

Pages (the popup, the side panel) and the background only ever talk through events ([PE-1](../requirements/non-functional-requirements.md#pe-1), [DL-12](../requirements/functional-requirements.md#dl-12)). Each event is a **declared class** with a name and payload fields, so the contract between them reads in one place: what a page may send, what it gets back, and what each payload holds. A manager in the background is triggered by one event and answers it with one answer ([technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) › C4 model, consolidated for level 4 › "Level 4 · message contract", revised on 5 Dec 2026).

- **Read-only.** An event says what happened; it does not change. Each field is a getter with no setter, and the instance is frozen, so an event class declares no instance fields of its own.
- **Validated on both sides.** Both sides build events from the same declaration, so a malformed event is caught where it is built and again where it arrives.
- **The context is YoLeo's.** Who sent an event, when, and for which request is set by YoLeo, never taken from the payload.

```
src/lib/events/
  index.js                          re-exports BaseEvent, BaseAnswer and the errors
  base_event.js                     BaseEvent: the context, validate, errors, payload, toMessage, fromMessage
  base_answer.js                    BaseAnswer: is, the built-in invalid and failed outcomes
  definition.js                     EventDefinition: the name, the fields, the rules and the outcomes; Outcome: one outcome and its fields
  mixins/event_definition_dsl.js    EventDefinitionDsl: named, field, validates
  mixins/answer_definition_dsl.js   AnswerDefinitionDsl: outcome
  errors.js                         EventError, ArgumentError, and ValidationError from the model library
```

Sending and subscribing are not here: the messaging transport ([#130](https://github.com/AlbertoHdezCerezo/yoleo/issues/130)) carries events, and the managers ([#157](https://github.com/AlbertoHdezCerezo/yoleo/issues/157)) are built on them.

## An event, start to finish

```js
import { BaseEvent } from '../lib/events/index.js'

export class DownloadChanged extends BaseEvent {
  static {
    this.named('download.changed')
    this.field('id', String, { required: true })
    this.field('status', String, { required: true, in: DOWNLOAD_STATUSES })
    this.field('percent', Number)
    this.validates('percentOnlyWhileRunning', { field: 'percent' })
  }

  percentOnlyWhileRunning () { return this.percent === null || this.status.startsWith('running:') }
}

const event = new DownloadChanged({ id: 'd1', status: 'running:fetch', percent: 50 }, { sender: 'background' })
event.status      // 'running:fetch' (read-only)
event.validate()  // true
event.toMessage() // { kind: 'event', name: 'download.changed', requestId: null, sender: 'background', sentAt: '…', payload: { … } }

DownloadChanged.fromMessage(message, sender) // rebuilt and validated on the other side
```

## The declarations

In the event's `static {}` block, built like every declared class in YoLeo on the declarations library ([declarations.md](declarations.md)): `EventDefinitionDsl`, which `BaseEvent` extends itself with, writes into the class's `EventDefinition`. The declarations read as a model's (see [models.md](models.md#the-declarations)):

| Declaration | What it does |
|---|---|
| `this.named(name)` | The name pages and managers subscribe to (`'download.changed'`). Required, and unique across YoLeo. |
| `this.field(name, type, { required, default, in })` | A payload field, read as `event.<name>`. The same types and options as a model attribute, through the model library's `Attribute`: `String`, `Number`, `Boolean`, `Array` or `Object`, a `default` (a value or a function), and `in` for the allowed values. |
| `this.validates(...rules, { field })` | Rules of the event's own, each an instance method named after the rule that returns `false` when the event breaks it. `field` says which field an error points at; without it the error is about the whole event. |

**Inheritance.** Each class's definition (`Event.definition`, an `EventDefinition`) starts as a copy of its parent's, so a subclass adds fields, rules and outcomes without changing its parent. A subclass declares a name of its own: names are unique.

**The definition is validated once,** the first time the event is used, and then claims the event's name. A wrong declaration raises the declarations library's `DeclarationError`, whose `owner` names the event:

- `named` missing, or a name another event already uses;
- a field or an outcome declared twice (an answer's outcomes may each carry a field of the same name, but none may repeat a field every outcome carries, nor be named `outcome`);
- a type outside the list, or a `default` outside `in`;
- a rule with no method of its name;
- a field named like a context field: `requestId`, `sender` or `sentAt`.

## An event instance

`new Event(fields, { requestId = null, sender, sentAt = now })` sets each declared field from `fields`, its default otherwise, then freezes the event. A key the event does not declare raises an `ArgumentError` naming the event and the key.

The **context** is the second argument, set by YoLeo:

| Context | What it is |
|---|---|
| `requestId` | The request the event answers or belongs to, or `null`. |
| `sender` | Where it was sent from: `'popup'`, `'sidePanel'`, `'manager'` or `'background'`. |
| `sentAt` | When it was sent, an ISO 8601 time; now, by default. |

`validate()` fills `errors` and returns whether it is empty, as a model's: each field's built-in rules in declared order (`required`, `type`, `in`), then the event's own rules in declared order. A rule pointing at a field that broke `required` is skipped. Each error is a `ValidationError` from the model library, with the field in `attribute` and the `rule`.

`payload` is the declared fields as a plain object.

## Answers

A manager answers its trigger with a `BaseAnswer`: an event with one **outcome** and the fields that outcome carries.

```js
import { BaseAnswer } from '../lib/events/index.js'

class StartDownloadAnswer extends BaseAnswer {
  static {
    this.named('downloads.start.answer')
    this.outcome('started', { download: [Object, { required: true }] })
    this.outcome('noAccount')
  }
}

const answer = new StartDownloadAnswer({ outcome: 'started', download: { … } }, { requestId, sender: 'manager' })
answer.outcome        // 'started'
answer.is('started')  // true
```

`BaseAnswer` extends itself with `AnswerDefinitionDsl` on top of the event's DSL. It is a plain mixin, not built with `definitionDsl`: an answer's definition is the `EventDefinition` it inherits from `BaseEvent`, and `outcome` writes into it.

| Declaration | What it does |
|---|---|
| `this.outcome(name, fields)` | One possible outcome and the fields it carries, each `[type, options]` with the options of `this.field`. |

Every answer also has two outcomes of its own:

| Outcome | Fields | When |
|---|---|---|
| `invalid` | `validationErrors` (required `Array`): the rules the trigger broke, as `ValidationError`s | The trigger did not validate. |
| `failed` | `reason` (required, `'INTERNAL'`) | Something went wrong in YoLeo itself. |

`outcome` is a field like any other: required, and one of the declared outcomes, `'invalid'` or `'failed'`. Only the fields of the answer's outcome may be given; a field of another outcome raises an `ArgumentError`. Those fields are validated as an event's, and `payload` holds the outcome with them, so the answer is rebuilt on the other side.

An `invalid` answer's `validationErrors` are read as `ValidationError`s, the same class a model's or an event's `errors` holds. They may be given as `ValidationError`s (a trigger's `errors`) or as what their `toObject()` returned; `payload` and `toMessage()` hold them as plain data (`{ model, attribute, rule }`), since an error's own fields do not survive a structured clone, and `fromMessage` builds them back with `ValidationError.fromObject()`. The field is not named `errors`: `answer.errors` stays the answer's own `validate()` result.

## Crossing the browser

`toMessage()` returns the plain data that crosses the browser (structured clone):

```js
{ kind: 'event', name: 'download.changed', requestId: 'r1', sender: 'background', sentAt: '2026-12-05T10:00:00.000Z', payload: { … } }
```

`Event.fromMessage(message, sender)` builds the event back on the other side and validates it, so the receiver reads `errors` before acting. Its `sender` is given by the receiving side from the browser's own sender information, never read from the message: a page cannot claim to be the background. A message whose values break the declaration becomes an event whose `validate()` is `false`; a message for another event's name, or with a field the event does not carry, raises an `ArgumentError`.

## Never logged

The payload may hold the user's links, document names and, for some events, the account's details: it is never logged ([SE-5](../requirements/non-functional-requirements.md#se-5)). `toString()` gives a short line for logs with the event's name, its `requestId` and its `sender`, and nothing else. A `ValidationError` names the event, the field and the rule, never the value.

## Errors

`src/lib/events/errors.js` has the library's errors, all extending `EventError`, except `ValidationError`, shared with the model library. A wrong declaration raises the declarations library's `DeclarationError`, as for every declared class.

| Error | When |
|---|---|
| `DeclarationError` (declarations library) | An event's definition is wrong; raised the first time it is used. |
| `ArgumentError` | A caller passes an event a field it does not carry, or `fromMessage` a message for another event. |
| `ValidationError` | A field breaks a rule; kept in `errors` by `validate()`, never thrown. |

## Not yet

Sending and subscribing ([#130](https://github.com/AlbertoHdezCerezo/yoleo/issues/130)), managers and their triggers ([#157](https://github.com/AlbertoHdezCerezo/yoleo/issues/157)), and the events of each area, written with the managers that publish them.
