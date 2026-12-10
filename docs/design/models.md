# Models

How YoLeo's data models are built: the `BaseModel` base class, the declarations a model uses to say what it holds, how it validates its values, how it is kept in the vault, and the callbacks and events around its writes. Tickets: [#122](https://github.com/AlbertoHdezCerezo/yoleo/issues/122) (attributes and validations), [#144](https://github.com/AlbertoHdezCerezo/yoleo/issues/144) (persistence) [#161](https://github.com/AlbertoHdezCerezo/yoleo/issues/161) (the Account model), [#168](https://github.com/AlbertoHdezCerezo/yoleo/issues/168) (the DownloadConfiguration model) [#214](https://github.com/AlbertoHdezCerezo/yoleo/issues/214) (fields and validations shared with events) and [#325](https://github.com/AlbertoHdezCerezo/yoleo/issues/325) (the Download and Attempt models) [#379](https://github.com/AlbertoHdezCerezo/yoleo/issues/379) (associations) and [#381](https://github.com/AlbertoHdezCerezo/yoleo/issues/381) (logs kept for the models that hold them).

## Models in YoLeo

The design follows Rails. A **model** holds business data and the rules about it: an Account, the DownloadConfiguration, a Download. Each has a small responsibility, and it acts as a form object: it can hold invalid values, it validates them on request, and it is saved once valid. A **library** under `src/lib/` holds the mechanics that are not business data: talking to the reMarkable cloud, logging, the vault, rendering components. A model uses libraries; a library knows no model of the app. A library may have a model of its own when what it keeps is a record: the logging library's `Log` (see [Loggable](#loggable)).

```
src/lib/models/
  base_model.js   BaseModel: the constructor, the attribute accessors, validate, errors, toObject, fromObject,
                  persistence (useDatabase, find, search, save, destroy, draft, fromRecord),
                  and events (usePublisher, Events)
  mixins/model_definition_dsl.js
                  ModelDefinitionDsl: the DSL (storedIn, attribute, validates, the callbacks, publishes, hasMany),
                  which BaseModel extends itself with
  definition.js   ModelDefinition: what a model declares, and the rules a definition follows
  callback_declaration.js
                  CallbackDeclaration: a method run at a moment of a save or a destroy; CALLBACK_MOMENTS
  event_declaration.js
                  EventDeclaration: an event published after a create, update or destroy, and the class it builds
  has_many_declaration.js
                  HasManyDeclaration: the models that point at a model, read with a method of its own
  model_store.js  ModelStore: what a model asks of the vault
  saved_values.js SavedValues: a model's values as last read or saved, and which attributes changed since
  errors.js       ModelError, ArgumentError, PersistenceError
  index.js        what a model imports
```

The DSL, the per-class definition, the attributes, the validations and their errors come from the declarations library, shared with stages, components and events (`docs/design/declarations.md`): `ModelDefinitionDsl` is built with `definitionDsl(ModelDefinition, ValidationsDsl, CallbacksDsl, { storedIn, attribute, publishes })`, and `ModelDefinition` extends `BaseDefinition`. A model's attributes are the library's `FieldDeclaration`s; its own validations are kept in a `Validations`; a broken rule is a `ValidationError`; a wrong declaration raises a `DeclarationError`. Events declare their fields and rules with the same classes, so the rules and the error shape live in one place.

## A model, start to finish

```js
import { BaseModel } from '../lib/models/index.js'

class Download extends BaseModel {
  static {
    this.attribute('link', String, { required: true })
    this.attribute('name', String, { required: true })
    this.attribute('status', String, { in: ['queued', 'running', 'succeeded'], default: 'queued' })
    this.attribute('attempts', Array)
    this.validates('nameHasNoSlash')
  }

  nameHasNoSlash (errors) {
    if (this.name?.includes('/')) errors.add('name', 'nameHasNoSlash')
  }
}

const download = new Download({ link: 'https://example.com/a.pdf', name: 'a/b' })
download.status     // 'queued' (the default)
await download.validate() // false
download.errors     // [ValidationError { field: 'name', rule: 'nameHasNoSlash' }]
download.toObject() // { link: 'https://example.com/a.pdf', name: 'a/b', status: 'queued', attempts: [] }
```

## The declarations

In the model's `static {}` block, the same declaration style as a component's (see [components.md](components.md#the-declarations)):

| Declaration | What it does |
|---|---|
| `this.storedIn(name)` | The vault store the model's records live in, and an `id` attribute (see [Persistence](#persistence)). A model that is never stored does not declare it. |
| `this.attribute(name, type, { required, default, in, normalize })` | One attribute (a `FieldDeclaration`), read and written as `model.<name>`. `type` is `String`, `Number`, `Boolean`, `Array` or `Object`; times are ISO 8601 strings. `default` is a value, or a function for one built fresh each time; without it the attribute starts as `null`, or as `[]` for `Array` and `{}` for `Object`. `in` lists the allowed values (an enum). `normalize` turns each value set into the one kept (see [Normalising](#normalising)). |
| `this.validates(...names)` | Validations of the model's own, each an instance method that reports the rules the model breaks into the `ValidationErrors` it is given, `errors.add(field, rule)`, with `field` `null` for an error about the whole model; or an async method doing the same (see [Rules that read the vault](#rules-that-read-the-vault)). The rule is named after the method. From the declarations library's `ValidationsDsl`. |
| `this.beforeSave(method)`, `afterSave`, `beforeCreate`, `afterCreate`, `beforeUpdate`, `afterUpdate`, `beforeDestroy`, `afterDestroy` | A callback: the name of a method of the model's own, which may be async, run at that moment of a save or a destroy (see [Callbacks](#callbacks)). |
| `this.publishes(name, { after, fields })` | An event the model publishes after it is created, updated or destroyed (see [Events](#events)). |
| `this.hasMany(name, { model, foreignKey, as, order, dependent })` | The models that point at this one, read with the async method `<name>()` (see [Associations](#associations)). |

**Inheritance.** Each class's definition (`Model.definition`, a `ModelDefinition`) starts as a copy of its parent's, so a subclass adds attributes and rules without changing its parent.

**The definition is validated once,** the first time the model is built. A wrong declaration raises the declarations library's `DeclarationError`, whose `owner` is the model's name, naming the declaration in its message:

- an attribute declared twice;
- a type outside the list;
- a `default` outside `in` (a default function is called to check it);
- a validation with no instance method of its name;
- a callback with no instance method of its name;
- an event that breaks one of the rules in [Events](#events);
- an association that breaks one of the rules in [Associations](#associations).

## Building a model

`new Model(values)` sets each declared attribute from `values`, its default otherwise. A key the model does not declare raises an `ArgumentError` naming the model and the key, since a typo would otherwise be lost silently.

Each attribute is a getter and a setter on the instance (`download.status = 'running'`). Values are not validated on assignment: like a form object, a model can hold invalid values until it is validated.

### Normalising

An attribute that declares `normalize`, a function, keeps each value set through it: when the model is built (from `new` or from the vault) and each time the attribute is assigned, like Rails' `normalizes`. The model never holds a value that is not normalised, so its rules, `toObject()` and the vault see the normalised one, and no model overrides `validate()` or `save()` for it. `null` and `undefined` are kept as they are, without calling the function, so it can rely on a value.

```js
class DownloadConfiguration extends BaseModel {
  static {
    this.attribute('site', String, { normalize: site => site.toLowerCase().replace(/^www\./, '') })
  }
}

const configuration = new DownloadConfiguration({ site: 'WWW.ArXiv.org' })
configuration.site               // 'arxiv.org'
configuration.site = 'Example.org'
configuration.site               // 'example.org'
```

`search(conditions)` compares the stored values as they are: a caller normalises what it looks for.

## `validate()` and `errors`

`await validate()` fills `errors` and returns whether it is empty. It is async, so a rule can read the vault. The definition's `errorsFor(model)` runs, in order:

1. each attribute's built-in rules, attribute by attribute in declared order:
   - `required`: the value is not `null`, `undefined` or `''`;
   - `type`: the value is of the declared type (a finite number for `Number`, a plain object for `Object`);
   - `in`: the value is one of the allowed ones;
2. the model's own validations, in declared order, each awaited (its `Validations`' `awaitErrorsFor`).

An attribute that breaks `required` is not checked further by its own rules. The model's own validations still run: one about an attribute that may be blank guards it itself and leaves the blank value to `required`. `type` and `in` accept a value that is not there (`null` or `undefined`) on an attribute that is not required.

### Rules that read the vault

Every rule about a model's values is a rule of its own, declared with `validates`, even one that compares the model with other stored records, such as "a website has at most one configuration". Such a rule is an async method; `validate()` awaits it, and `save()` returns `false` with the rule in `errors` like any other. The model's own rules run together and their errors keep the declared order.

```js
class DownloadConfiguration extends BaseModel {
  static {
    this.storedIn('downloadConfigurations')
    this.attribute('site', String)
    this.validates('siteIsUnique')
  }

  async siteIsUnique (errors) {
    const matching = await DownloadConfiguration.search({ site: this.site })
    if (matching.some(configuration => configuration.id !== this.id)) errors.add('site', 'siteIsUnique')
  }
}
```

A model throws a `DomainError` only for a move that is not saving its values, such as destroying the default configuration or connecting a second account: there are no values to list errors about.

Each error is the declarations library's `ValidationError` (not a `ModelError`), with two fields of its own:

- `field`: the attribute it is attached to, `null` when it is about the whole model;
- `rule`: the rule broken, `'required'`, `'type'`, `'in'` or the name of one of the model's own.

It never holds the value, which may be the user's ([SE-5](../requirements/non-functional-requirements.md#se-5)). Errors are kept, not thrown. The rule names are what the UI will translate later ("the name can't contain /"). `toObject()` gives an error's plain form, `{ field, rule }`, and `ValidationError.fromObject()` builds it back (see [declarations.md](declarations.md#validationerror)).

## `toObject()` and `fromObject()`

`toObject()` returns a plain object with every attribute by name, for the vault. `Model.fromObject(object)` builds the model back. Keys the model does not declare are left out, not refused: records outlive the code, and an older or newer version of YoLeo may have written them.

## Persistence

Models are kept in the vault ([storage.md](storage.md)), so everything that matters is stored as soon as it changes and survives the background being stopped ([DA-4](../requirements/functional-requirements.md#da-4)). Each model keeps its records in its own store, by id. The design calls for "a simple Rails-like interface" with no Rails-style `where`: `find`, `search`, `save` and `destroy`.

```js
class Download extends BaseModel {
  static {
    this.storedIn('downloads')
    this.attribute('link', String, { required: true })
    this.attribute('status', String, { in: ['queued', 'running', 'succeeded', 'failed'], default: 'queued' })
  }
}

BaseModel.useDatabase(database)               // once, where the background starts

const download = new Download({ link: 'https://example.com/a.pdf' })
download.draft                                // true: never saved
await download.save()                         // true: validated, given an id, stored
download.id                                   // 'c0a8…'

await Download.find(download.id)              // → a Download
await Download.search({ status: 'running' })  // → [Download, …]
download.status = 'succeeded'
await download.save()                         // writes only status
await download.destroy()
```

### Declaring and connecting

- `this.storedIn(name)` names the vault store, one of those the database was opened with. It also gives the model an `id` attribute, a `String` that `save()` sets the first time with `crypto.randomUUID()`. It is not declared by hand: declaring `id` as well raises a `DeclarationError` (an attribute declared twice).
- `BaseModel.usePublisher(publisher)` sets what every model's events are published through, the same way (see [Events](#events)).
- `BaseModel.useDatabase(database)` sets the `Database` every stored model uses, once, where the background starts, like Rails' connection. It also takes a promise of the database, still opening: each operation waits for it, and rejects with its `StorageError` when it cannot open ([background.md](background.md#a-database-that-is-still-opening)). Tests set a fresh one per test with `fake-indexeddb`.

Reading or writing a model before a database is set, or a model that declares no store, raises a `PersistenceError`.

### Reading

| Method | Returns |
|---|---|
| `Model.find(id)` | The model. A missing id raises the vault's `RecordNotFoundError`. |
| `Model.search(conditions = {})` | The models whose attributes equal every value in `conditions` (`{ status: 'running' }`); with none, every model in the store. A key the model does not declare raises an `ArgumentError`. |

`Model.fromRecord(record)` builds a model as stored, not a draft, as `find` and `search` do: saving it writes only what changed since. A model's events read their model with it.

`search` is equality only, on purpose: the design keeps it simple, not a query language. It reads every record and filters in memory; there are no indexes until a list needs them (PE-7). Models come back through `fromObject`, an instance of the class asked, without the keys the model no longer declares.

### Writing

- **Drafts.** `draft` is `true` for a model built with `new` that was never saved, and `false` once saved or when read with `find` or `search`, like Active Record's `new_record?`.
- **Validating before saving.** `await validate()` says whether a model is valid without saving it. `save()` runs the same validations first: when they fail it writes nothing and returns `false`, with `errors` listing every broken rule as `ValidationError`s (each with its `field` and `rule`), as in Active Record. Otherwise it writes and returns `true`, with `errors` empty.
- **Saving a draft** gives it an id and puts the whole record in the store.
- **Saving a stored model** writes nothing, and runs no callbacks, when no attribute changed. Otherwise it writes only the attributes changed since it was read or last saved, with the vault's `update`, in one transaction. The pipeline saving a download's status and the user changing another attribute of the same download each read it, change one attribute and save; writing the whole model would put back the value the other one changed. Values are compared as JSON, so an array changed in place (`attempts.push(…)`) counts as changed. Keys of the record the model no longer declares stay in the vault.
- **Destroying** deletes the record. A destroyed model cannot be saved again (`PersistenceError`): build a new one.

Vault errors (`StorageError`, `StorageFullError`, `RecordNotFoundError`) pass through unchanged; the managers turn them into events.

`ModelStore` (`model_store.js`) is what a model asks of the vault: it holds the database and the store's name, refuses to be built without either, and speaks in plain records. `SavedValues` (`saved_values.js`) holds a model's values as last read or saved and tells which attributes changed since.

## Callbacks

Rails-style callbacks run code of the model's own around its writes. Each is declared with the name of an instance method, which may be async; there are no conditions (`if:`), so a callback that runs only sometimes checks for itself.

```js
class Download extends BaseModel {
  static {
    this.storedIn('downloads')
    this.attribute('updatedAt', String)
    this.beforeSave('stampUpdatedAt')
  }

  stampUpdatedAt () { this.updatedAt = new Date().toISOString() }
}
```

| Write | Callbacks, in order |
|---|---|
| `save()` of a draft (create) | `beforeSave`, `beforeCreate`, the write, `afterCreate`, `afterSave` |
| `save()` of a stored model with changes (update) | `beforeSave`, `beforeUpdate`, the write, `afterUpdate`, `afterSave` |
| `destroy()` | `beforeDestroy`, the delete, `afterDestroy` |

- Callbacks of one moment run in declared order, each awaited before the next. Events are after-callbacks, in that same order.
- `save()` validates first: an invalid model runs no callback. A stored model with no changes runs none either.
- What a before-callback changes is written. Nothing halts a write by returning `false`: a before-callback that throws stops it, and nothing is written. An after-callback that throws makes `save()` or `destroy()` reject, with the record already written or deleted.

## Events

A model announces its own writes to the open pages: it declares the events, and its after-callbacks publish them.

```js
class Download extends BaseModel {
  static {
    this.storedIn('downloads')
    this.attribute('name', String, { required: true })
    this.attribute('status', String, { default: 'queued' })
    this.publishes('DownloadCreated', { after: 'create' })                     // every attribute
    this.publishes('DownloadUpdated', { after: 'update', fields: ['status'] }) // id and status
  }
}

Download.Events.DownloadUpdated.definition.name // 'downloads.updated'
Download.Events.DownloadUpdated.subscribe(context, (event) => this.show(event.download))
```

- **The event** is a `BaseEvent` subclass the model builds, reached as `Model.Events.<name>` and named `<store>.<created|updated|destroyed>`. Its fields are the model's own `FieldDeclaration`s: every attribute when `fields` is omitted, otherwise `id` and those listed. The payload is flat: one field per attribute.
- **Its name** is `<Subject><Created|Updated|Destroyed>`, matching `after`. Subscribers read the model as `event.<subject>` (`event.download`), built with `Model.fromRecord(payload)`, so the getter's name comes from the event's name, not from the model's class name, which minification renames.
- **A partial model.** For an event declared with `fields`, `event.<subject>` holds only the attributes the event carries; the others hold their defaults, not the stored values. Saving it writes only what changed, but it validates like any model, so a required attribute the event does not carry makes the save fail.
- **Publishing.** The events go through the publisher `BaseModel.usePublisher(publisher)` set: anything with `publish(event)` and `sender`, the sender the events are from. The background sets its `EventBroadcaster` (sender `'background'`); a page will set its `MessageClient` once the pages start in one place; specs and stories set a `MockApplicationContext` or a publisher of their own.
- **No publisher.** Saving or destroying a model that declares events when no publisher is set raises a `PersistenceError` before anything is written.
- **Publishing fails.** The publish runs after the write, so `save()` or `destroy()` rejects with the publisher's error and the write stays.

The rules an event declaration follows, checked with the model's other declarations: `after` is `create`, `update` or `destroy`; the name ends in its past tense (`Created`) after a subject; the model is stored; every name in `fields` is an attribute; no attribute is named like the subject; and only one event is published at each moment.

## Associations

A model that other models point at declares them with `hasMany`, as in Rails, and reads them with the async method it gets: they are in the vault, so reading them is a search. Ticket: [#379](https://github.com/AlbertoHdezCerezo/yoleo/issues/379).

```js
class Download extends BaseModel {
  static {
    this.storedIn('downloads')
    this.hasMany('attempts', { model: () => Attempt, foreignKey: 'downloadId', order: 'number', dependent: 'destroy' })
  }
}

await download.attempts()   // Attempt.search({ downloadId: download.id }), by number
await download.destroy()    // the download, then each of its attempts
```

| Option | |
|---|---|
| `model` | A function returning the associated class: two models may import each other (`Download` and `Attempt` do), and minification renames classes, so a model is never found by its name. |
| `foreignKey` | Their attribute holding this model's `id`. |
| `as` | Instead of `foreignKey`, for models that can belong to several kinds of model (a polymorphic association): they declare `<as>Type`, the owner's store (`'downloads'`, which minification does not rename), and `<as>Id`, its id. `hasMany('comments', { model: () => Comment, as: 'commentable' })` reads the comments whose `commentableType` is this model's store and `commentableId` its id. |
| `order` | Their attribute they are sorted by, ascending; unsorted without it. |
| `dependent: 'destroy'` | Destroying this model then destroys each of them through its own `destroy()`, so their callbacks and events run. The owner goes first: stopped halfway, what is left are models nothing points at, never an owner without them. Without it, they stay. |

The association is an `afterDestroy` callback (`HasManyDeclaration`, run in declared order with the others), which destroys its models only when dependent. Its method is defined on the model's prototype.

The rules, checked with the model's other declarations the first time it is built, when `model()` can be called as both modules are loaded:

- the model is stored;
- it has no method of its own, nor attribute, with the association's name;
- it gives either `foreignKey` or `as`, not both;
- the associated model declares the foreign key, or `<as>Type` and `<as>Id`, and the `order` attribute;
- `dependent`, when given, is `'destroy'`.

Not yet: `belongsTo`, `hasOne`, `through`, loading associations ahead of time, keeping what was read, `dependent: 'nullify'`, and indexes. Each comes with the ticket that needs it.

## Errors

`src/lib/models/errors.js` has the library's errors, all extending `ModelError`. A wrong definition raises the declarations library's `DeclarationError` instead (`src/lib/declarations/errors.js`), the first time the model is built, and a broken rule is the declarations library's `ValidationError`.

| Error | When |
|---|---|
| `ArgumentError` | A caller passes `new Model()` or `Model.search()` a key the model does not declare. |
| `PersistenceError` | A model reads or writes the vault when no database is set or it declares no store, a destroyed model is saved, or a model that publishes events is saved or destroyed with no publisher set. |

## The app's models

The models themselves live in `src/app/models/`, one file each, built on `BaseModel`. They hold the business rules and never talk to the reMarkable cloud: the managers do, then tell the model what happened, and rescue the model's errors into answers for the user.

```
src/app/models/
  account.js                 Account
  attempt.js                 Attempt
  attempt_states.js          ATTEMPT_STATES, FINISHED_ATTEMPT_STATES
  download.js                Download
  download_configuration.js  DownloadConfiguration
  job.js                     Job
  notice.js                  Notice, NOTICE_KINDS
  errors.js                  DomainError and each model's errors
```

`DomainError` is the base of the business errors a model throws: a request that breaks a rule of the domain, such as connecting a second account. It is not a `ModelError`, which is about the library's mechanics. Each model adds its own errors to `errors.js`. Like a `ValidationError`, a domain error's message never holds a value that is the user's, such as the cloud's id for the account ([SE-5](../requirements/non-functional-requirements.md#se-5)).

| Error | Thrown by | When |
|---|---|---|
| `NoAccountError` | `Account.connected()` | No account is connected ([DL-15](../requirements/functional-requirements.md#dl-15)). |
| `AccountAlreadyConnectedError` | `Account.connect()` | An account is already in use ([PA-3](../requirements/functional-requirements.md#pa-3), [PA-6](../requirements/functional-requirements.md#pa-6)). |
| `AccountStateError` | `#loseAccess`, `#clear`, `#disconnect` | The account's status does not allow the move. |
| `DefaultDownloadConfigurationError` | `DownloadConfiguration#destroy()` | The default is asked to be destroyed. |
| `DownloadStateError` | `Download#retry`, `#downloadAgain`, `#pause`, `#resume`, `#cancel`, `#destroy`; `Attempt#record…`, `#pause`, `#resume`, `#cancel` | The latest attempt's state does not allow the move. |

## Account

The reMarkable account YoLeo is connected to ([UC1](../requirements/use-cases.md#uc1)–[UC4](../requirements/use-cases.md#uc4)). It holds what YoLeo shows about the connection, its state and since when ([PA-2](../requirements/functional-requirements.md#pa-2)), and the rules of connecting and disconnecting.

| Attribute | |
|---|---|
| `cloudAccountId` | Required. The cloud's stable id for the account, the user's `sub`: the same across reconnections. |
| `status` | `connected` (the default), `accessLost` or `disconnected`. |
| `connectedAt` | Required. When it last connected, ISO 8601. |
| `accessLostAt`, `accessLostReason` | When and why the access was lost: `signed-out` or `another-account`, as the cloud library reports it. |

**Connecting is the browser's sign-in.** With the web API, the user signs in at my.remarkable.com and the manager asks the cloud who is signed in ([remarkable-cloud.md](remarkable-cloud.md#connecting)); there is no pairing code, which belongs to the sync API later. `Account.Connect` then calls `Account.connect({ cloudAccountId })` with the answer ([managers.md](managers.md#the-account-managers)).

**No e-mail address.** YoLeo keeps none ([SE-8](../requirements/non-functional-requirements.md#se-8)); Alberto decided it on 8 Dec 2026 ([#329](https://github.com/AlbertoHdezCerezo/yoleo/issues/329)). A record written before keeps its own in the vault, since saving writes only the attributes that changed, but nothing reads it.

```js
const account = await Account.connect({ cloudAccountId: cloud.id })
await Account.current()        // the account in use, connected or with its access lost, or null
await Account.connected()      // the connected account, or NoAccountError

await account.loseAccess('signed-out')
await account.clear()
await account.disconnect()
```

### States

```
             connect                    loseAccess(reason)
(none) ──────────────▶ connected ─────────────────────▶ accessLost
                        │   ▲                              │
             disconnect │   │ connect                      │ clear
                        ▼   │                              ▼
                     disconnected ◀────────────────────────┘
```

| Move | From | To | Records |
|---|---|---|---|
| `Account.connect()` | no account in use | `connected` | `connectedAt`; the access-lost time and reason forgotten |
| `#loseAccess(reason)` | `connected` | `accessLost` | `accessLostAt`, `accessLostReason` ([PA-5](../requirements/functional-requirements.md#pa-5)) |
| `#clear()` | `accessLost` | `disconnected` | nothing: when and why the access was lost stay ([PA-6](../requirements/functional-requirements.md#pa-6)) |
| `#disconnect()` | `connected` | `disconnected` | nothing ([PA-4](../requirements/functional-requirements.md#pa-4)) |

A move from any other status throws an `AccountStateError` and writes nothing. Each move saves the account and returns whether it was valid and written, like `save()`; `connect` returns the account, whose `errors` say why when it was not written.

**One account in use.** The account in use is the one connected or with its access lost; there is at most one ([PA-3](../requirements/functional-requirements.md#pa-3)). `connect` refuses with `AccountAlreadyConnectedError` while there is one, even when it is the same account: an account whose access was lost is cleared by the user before connecting again ([PA-6](../requirements/functional-requirements.md#pa-6)), so the withdrawal is never passed over in silence.

**Records are kept.** Disconnecting and clearing change the status; nothing destroys an account. The history points at its record, and `connect` reuses the record with the same `cloudAccountId`, so connecting the same account again brings its downloads back ([PA-7](../requirements/functional-requirements.md#pa-7)).

**Times.** `connect` and `loseAccess` take an optional `now` clock, as the pipeline does, so tests set the times.

Telling the user is the managers' (`Account.Connect`, `Account.Unpair`); what downloads do when the account is unpaired is not decided yet.

## DownloadConfiguration

Named for downloads, so it is not mistaken for the user's own settings (the profile, [PR-1](../requirements/functional-requirements.md#pr-1)). Where a download goes and what it accepts ([UC36](../requirements/use-cases.md#uc36)–[UC39](../requirements/use-cases.md#uc39)): a folder on the reMarkable, an optional size limit and the formats it accepts. Every download uses the configuration in use for its link ([UC8](../requirements/use-cases.md#uc8)): the fetch and parse stages are to read its `sizeLimit` ([DL-14](../requirements/functional-requirements.md#dl-14)) and its `acceptedFormats` ([CO-4](../requirements/functional-requirements.md#co-4)).

| Attribute | |
|---|---|
| `kind` | Required. `default` or `site`. |
| `site` | The website, for a site configuration only: a host name, stored in lower case without a leading `www.` (`arxiv.org`). |
| `folderPath` | Required. The folder documents go to, from the top level of the reMarkable (`/YoLeo`, `/Papers/2026`). |
| `sizeLimit` | In bytes; `null` for no limit. The configuration editor shows megabytes, and `ConfigurationEditor.optionsFor` converts: 1 MB is 1,000,000 bytes. |
| `acceptedFormats` | `['pdf']`, `['epub']` or both; `null` for every supported format. `SUPPORTED_FORMATS` lists them, in the order the configuration editor shows them. |

```js
const configuration = await DownloadConfiguration.forLink('https://arxiv.org/pdf/1706.03762.pdf')
configuration.folderPath          // '/Papers' from the site's configuration, or '/YoLeo' from the default

await DownloadConfiguration.default()     // the default, created with CO-1's values on first use
await DownloadConfiguration.forSite('arxiv.org')  // the site's configuration, or null
await DownloadConfiguration.sites()       // every website's configuration, by the website's name

const site = new DownloadConfiguration({ kind: 'site', site: 'arxiv.org', folderPath: '/Papers', acceptedFormats: ['pdf'] })
await site.save()                 // false with errors when invalid (CO-2, CO-3)
await site.destroy()              // its links follow the default again (CO-5)
```

**One default, one per website.** There is always exactly one default configuration. `DownloadConfiguration.default()` returns it, and creates and stores it the first time with [CO-1](../requirements/functional-requirements.md#co-1)'s values: the folder `/YoLeo`, no size limit, every supported format. Calls made while it is being looked up share that lookup, so downloads started together never create two. A website has at most one configuration ([CO-3](../requirements/functional-requirements.md#co-3)). Both are rules of the model's own that read the vault ([Rules that read the vault](#rules-that-read-the-vault)): saving a second default breaks `isTheOnlyDefault`, and a second configuration for a website breaks `siteIsUnique`, so `save()` returns `false` with the reason and writes nothing. Destroying the default is not a save, so it throws a `DefaultDownloadConfigurationError`.

**The one in use.** `DownloadConfiguration.forLink(link)` is the configuration of the link's website when there is one, otherwise the default ([CO-3](../requirements/functional-requirements.md#co-3)); a link that is not a URL gets the default too, and its fetch fails later with its own reason. A website is matched by its exact host name apart from a leading `www.`: `arxiv.org` covers `www.arxiv.org`, not `export.arxiv.org`. `site` declares `normalize` ([Normalising](#normalising)) to the same form, so `WWW.ArXiv.org` is held and stored as `arxiv.org` as soon as it is set.

**Rules.** Each is a validation of the model's own, so an invalid change is refused with the reason and the stored values stay ([CO-2](../requirements/functional-requirements.md#co-2)):

| Rule | On | Broken by |
|---|---|---|
| `folderPathIsAbsolute` | `folderPath` | a path that does not start with `/` |
| `folderPathHasNoEmptyName` | `folderPath` | a nameless folder, `/YoLeo//Papers` or `/YoLeo/`; `/` alone is the top level |
| `sizeLimitIsPositive` | `sizeLimit` | anything but a whole number above 0, or `null` |
| `acceptedFormatsAreSupported` | `acceptedFormats` | a format other than `pdf` and `epub` |
| `acceptedFormatsAreNotEmpty` | `acceptedFormats` | `[]`: at least one format, or `null` for all |
| `siteIsAHostName` | `site` | a link, a path or a port (`https://arxiv.org`, `arxiv.org/pdf`) |
| `siteIsRequiredForSites` | `site` | a site configuration with no website |
| `siteOnlyForSites` | `site` | a website on the default |
| `siteIsUnique` | `site` | another configuration stored for the same website |
| `isTheOnlyDefault` | the whole configuration | another default stored |

`acceptedFormats` is `null` rather than a list of every format, as the design asks, so "every supported format" stays true when a format is added.

**No folder ids.** Only the path is kept: the Uploader finds the folder by its path each time and creates it when missing ([#133](https://github.com/AlbertoHdezCerezo/yoleo/issues/133), [CO-1](../requirements/functional-requirements.md#co-1)), so a folder renamed or deleted on the reMarkable never leaves a configuration pointing at nothing.

Links and website names are the user's: never logged nor put in an error message ([SE-5](../requirements/non-functional-requirements.md#se-5)). The managers that show and edit configurations come with UC36–UC40.

## Job

One piece of work YoLeo does in the background, such as a download ([UC8](../requirements/use-cases.md#uc8)). The [background worker](workers.md) moves it from lane to lane; every move is saved, so each step is recorded ([DA-2](../requirements/functional-requirements.md#da-2)) and nothing waiting is lost when the background stops.

| Attribute | |
|---|---|
| `type` | Required. What kind of work it is (`'download'`); other kinds come with their own lanes. |
| `lane` | Required. The name of the lane it waits in or runs in (`'fetch'`, `'send'`). |
| `status` | `pending` (the default), `running`, `succeeded`, `failed`, `paused` or `cancelled`: how it is doing in its lane. |
| `priority` | A number, 0 by default. Higher goes first; within a priority, the one queued first. Nothing raises it yet: it is there so downloads can be prioritised later. |
| `input` | What the first stage of its lane receives; each lane hands its output on to the next. It may hold a link or a document name, so it is never logged ([SE-5](../requirements/non-functional-requirements.md#se-5)). |
| `step` | The last status its lane's pipeline reported (`running:fetch`); null between lanes. |
| `failure` | Why it failed: the `JobFailure`'s stage, reason, whether a retry may help, and details, as plain data. Empty until then. |
| `queuedAt` | Required. When it was queued, ISO 8601. |
| `resumeFrom` | The stage of its lane to resume in once paused while running; null to start the lane from its beginning. |
| `resumeMidStage` | Whether it was paused in the middle of `resumeFrom`, which then continues (`resuming: true`); false by default. |

```js
await new Job({ type: 'download', lane: 'fetch', input: { link }, queuedAt: now.toISOString() }).save()
await Job.findByStatus('pending')     // every pending job, any lane, in no particular order

await job.start()                     // running
await job.recordStep('running:fetch')
await job.pause({ input, resumeFrom: 'fetch', resumeMidStage: true })  // paused; a pending job keeps what it had
await job.resume()                    // pending again, in its place
await job.cancel()                    // cancelled
await job.moveTo('send', { input })   // pending in the next lane, its step and resume point cleared
await job.succeed()
await job.fail(failure)               // failed, with the JobFailure as plain data
```

Each move saves the job and returns whether it was valid and written, like `save()`. The worker is the only one that moves a job; which job goes next is the `WaitQueue`'s ([workers.md](workers.md#whose-turn-it-is)).

## Download and Attempt

What the reader asked for and what became of it ([UC8](../requirements/use-cases.md#uc8), [UC12](../requirements/use-cases.md#uc12), [UC14](../requirements/use-cases.md#uc14), [UC15](../requirements/use-cases.md#uc15), [UC18](../requirements/use-cases.md#uc18)). Three records take part, each stored on its own, pointing at the others by id; no model holds another (decided with Alberto, 8 Dec 2026):

- a **Download** is the reader's record: one link they asked to send, its name and the folder they chose;
- an **Attempt** is one try at it, with everything the reader sees and keeps about that try ([DA-1](../requirements/functional-requirements.md#da-1), [DA-2](../requirements/functional-requirements.md#da-2)), with no limit ([HI-1](../requirements/functional-requirements.md#hi-1)); it points at its download (`downloadId`) and at the job running it (`jobId`);
- a **Job** stays the worker's unit of work ([Job](#job)): it knows nothing of downloads, and the history outlives it.

```
Download 1 ──── n Attempt n ──── 0..1 Job
(the reader's)    (each try)          (the worker's)
```

```js
const download = await Download.start({ link: 'https://example.com/papers/attention.pdf' })
download.name                              // 'attention' (DL-4)
const attempt = await download.latestAttempt()
attempt.state                              // 'queued', or 'failed' with NO_ACCOUNT when none is connected (DL-15)
attempt.folderPath                         // '/YoLeo', from the configuration for the link

await attempt.recordJob(job)               // 'reading' while the job runs in the fetch lane
await attempt.recordProgress({ done: 5242880, total: 10485760 })
await attempt.recordDocument({ documentId, format: 'pdf', sizeBytes })
attempt.logger().info('fetch: started', { stage: 'fetch' }) // a Log, kept as the attempt's (Loggable)
await attempt.logs()                       // its logs, oldest first

await download.retry()                     // a new attempt, if the latest may be tried again (SH-2)
await download.downloadAgain()             // the same, or a new attempt after one on the reMarkable (UC18)
await download.pause()                     // its latest attempt paused, while queued or reading (UC9)
await download.resume()                    // a paused attempt queued again; an interrupted one, a new attempt (UC10)
await download.cancel()                    // its latest attempt cancelled, while queued, reading or paused (UC11)
await Download.unfinished()                // downloads whose latest attempt is queued, reading, sending or paused
await download.destroy()                   // the Downloads list's Remove, once the latest attempt finished
```

The models neither create nor run jobs: the Downloads managers create the job for an attempt and the worker runs it; the recorder tells the attempt what the job did.

### Download

| Attribute | |
|---|---|
| `link` | Required. A web address, `http` or `https` (`linkIsAWebAddress`). |
| `name` | Required, not blank (`nameIsNotBlank`): the reader's, else `Download.nameFor(link)`. |
| `folderPath` | The folder the reader chose, from the top level (`folderPathIsAbsolute`); `null` for the configuration's. |
| `requestedAt` | Required. When it was asked for, ISO 8601. |
| `state` | Required. Its latest attempt's state, kept the same by the attempt so `search` finds it. `queued` by default. |

**The name** ([DL-4](../requirements/functional-requirements.md#dl-4)). `Download.nameFor(link)` is the last part of the link's path, decoded, without its extension: `…/papers/attention.pdf` → `attention`, `…/download?id=123` → `download`. When the path is empty, it is the host. `DocumentUrl#documentName` (`src/lib/link_scraper/`) works it out, next to the file name the page's document list shows.

**Starting.** `Download.start({ link, name, folderPath })` saves the download and its attempt 1. Invalid, it saves nothing and returns the download with `errors` filled. Attempt 1 takes the configuration in use for the link (`DownloadConfiguration.forLink`) and the connected account, and is `queued`. With no account connected, the download is still kept: attempt 1 is `failed` at once with the send stage's `NO_ACCOUNT` reason, retryable, with no job, so a retry after connecting sends it ([DL-15](../requirements/functional-requirements.md#dl-15)).

| Method | |
|---|---|
| `#attempts()`, `#latestAttempt()` | Its attempts, by number (`hasMany`, [Associations](#associations)); the one with the highest. |
| `#retry()` | Attempt n + 1 from the beginning, with the configuration and account in use now, `queued` ([SH-2](../requirements/functional-requirements.md#sh-2), [SH-9](../requirements/functional-requirements.md#sh-9)). The attempts before keep their log and failure. A `DownloadStateError` unless the latest attempt is retryable. |
| `#downloadAgain()` | Download again ([UC18](../requirements/use-cases.md#uc18), [UC19](../requirements/use-cases.md#uc19)): attempt n + 1 after one on the reMarkable, as `#retry` otherwise, and refused as it is. |
| `#pause()`, `#cancel()` | Its latest attempt's `pause` or `cancel` (below); it takes the attempt's state. Returns the attempt. |
| `#resume()` | A paused attempt goes on: its `resume` (below). An interrupted one ended, and files are never kept, so it starts again from the beginning: `#retry` ([UC10](../requirements/use-cases.md#uc10)). A `DownloadStateError` otherwise. Returns the attempt that goes on. |
| `#destroy()` | Removes it, and its attempts with it (`dependent: 'destroy'`). A `DownloadStateError` while the latest attempt is unfinished. |
| `Download.unfinished()`, `Download.finished()` | By the mirrored `state`. |
| `Download.sentBefore(link)` | Of the downloads of `link` on the reMarkable (by the mirrored `state`), the latest attempt that finished last, with its `finishedAt` and `folderPath`; `null` when the link never reached it. The preview's `sentBefore` check ([DL-6](../requirements/functional-requirements.md#dl-6); [downloads.md](downloads.md#previewing)). |

### Attempt

| Attribute | |
|---|---|
| `downloadId` | Required. |
| `jobId` | The job running it; `null` when it never queued (no account). |
| `number` | Required. 1, 2, … within its download. |
| `state` | Required. One of `ATTEMPT_STATES`, `queued` by default. |
| `folderPath`, `documentName` | Required. Where it goes and its name there: the reader's folder, else the configuration's, when it began. |
| `configuration` | Required. The configuration it used, as plain data (`toObject()`), so a later change to it does not rewrite the history. |
| `accountId` | The account it was sent for; `null` when none was connected. |
| `progress` | `{ done, total }` bytes; `null` until the first. |
| `failure` | The job's failure as plain data (stage, reason, retryable, …); `null` unless it failed. |
| `format`, `sizeBytes` | Once the document is read. |
| `documentId` | The reMarkable document, once sent ([DL-13](../requirements/functional-requirements.md#dl-13)). |
| `steps` | The stages it went through, in order, with their times ([DA-2](../requirements/functional-requirements.md#da-2)): `{ stage, state, startedAt, endedAt, detail, percent }`, one per stage it entered (`fetch`, `parse`, `send`). `state` is the attempt's word while in it, or `paused`, `cancelled` or `failed` when it closed without getting through; `detail` the failure's reason, or `null`; `percent` how much of it is done. |
| `startedAt`, `finishedAt` | ISO 8601. |

**States.** `ATTEMPT_STATES` (`attempt_states.js`, apart from `Attempt` so `Download` can declare its `state` with them) are the reader's words, the ones `StateLabel.forDownload` draws. `recordJob(job)` is the only place a job becomes a state:

| Job | Attempt |
|---|---|
| `pending` | `queued` |
| `running` in the fetch lane (the fetch and parse stages) | `reading` |
| `running` in the send lane | `sending` |
| `paused` / `cancelled` | `paused` / `cancelled` |
| `failed` | `failed`, with the job's failure |
| `succeeded` | `onYourRemarkable` |

`interrupted` is never a job's: recovery sets it after the background stopped ([#206](https://github.com/AlbertoHdezCerezo/yoleo/issues/206)). An attempt is **finished** once `cancelled`, `interrupted`, `failed` or `onYourRemarkable` (`FINISHED_ATTEMPT_STATES`), and `finishedAt` is set then. It is **retryable** when `cancelled`, `interrupted`, or `failed` with a retryable failure.

**The reader's moves.** `pause()`, `cancel()` and `resume()` change the attempt as the reader asks, from the Downloads list ([managers.md](managers.md#the-downloads-managers)), and write its state on the download. `pause` while `queued` or `reading`: once sending has started it can no longer be paused, and finishes ([UC9](../requirements/use-cases.md#uc9)); the open step closes as `paused`, and the progress stays. `cancel` while `queued`, `reading` or `paused` ([UC11](../requirements/use-cases.md#uc11)): it ends `cancelled`, with `finishedAt`, the open step closing so. `resume` while `paused`: it is `queued` again, for the worker to go on from its progress ([UC10](../requirements/use-cases.md#uc10)). Any other state raises a `DownloadStateError`. The worker is not told yet ([managers.md](managers.md#the-downloads-managers)).

**Recording.** `recordJob(job)`, `recordProgress({ done, total })`, `recordDocument({ documentId, format, sizeBytes })` (any of them; what is not given is kept) each save. A save writes only what changed ([Writing](#writing)), but `steps` is written whole, so two instances recording steps or progress at once would undo each other's: one recorder holds an attempt while it runs. Its log is not an attribute: each log is a record of its own ([Loggable](#loggable)), so writing one never rewrites the attempt.

**Steps.** `recordJob` reads the job's `step` while it runs: `running:<stage>` and `retrying:<stage>` are in that stage, anything else in none. When the stage changes, the open step closes (`endedAt`; `paused`, `cancelled` or `failed` as its state when the attempt stopped there, with the failure's reason as `detail`) and a step opens for the new stage. A retry of the same stage stays in its step; a stage entered again after a pause gets a new one. `recordProgress` also sets the open step's `percent`. The Downloads view ([#336](https://github.com/AlbertoHdezCerezo/yoleo/issues/336)) draws `steps` and the attempt's logs as each attempt's story. A record on a finished attempt throws a `DownloadStateError`; a log may still be written: what happened as it ended is logged after. `recordJob` also writes the state on the download.

Links and names are the reader's: never logged nor put in an error message, which names the download or attempt by id and its state ([SE-5](../requirements/non-functional-requirements.md#se-5)).

## Loggable

A model that holds logs includes the `Loggable` mixin (`src/app/models/mixins/loggable.js`), a Rails concern: `Attempt` is the first ([DA-2](../requirements/functional-requirements.md#da-2), [DA-4](../requirements/functional-requirements.md#da-4)). Ticket: [#381](https://github.com/AlbertoHdezCerezo/yoleo/issues/381).

```js
class Attempt extends BaseModel {
  static {
    this.storedIn('attempts')
    include(this, Loggable)       // declares hasMany('logs', { as: 'loggable', order: 'at', dependent: 'destroy' })
  }

  loggerContext () { return { attempt: this.number } }
}

const logger = attempt.logger()                  // a Logger on a DatabaseStore for it, the same one each time
logger.info('fetch: started', { stage: 'fetch' }) // a Log, saved with loggableType 'attempts' and the attempt's id
await attempt.logs()                             // [Log, …], oldest first
await download.destroy()                         // its attempts, and their logs
```

| Member | |
|---|---|
| `logs()` | Its logs, oldest first by `at` (a polymorphic `hasMany`, [Associations](#associations)); removed with it. |
| `logger()` | A `Logger` on a `DatabaseStore` that keeps logs as this model's, with its `loggerContext()` added to every log. Built once per model instance and kept (in a `WeakMap`), so every call logs through the same store. A `PersistenceError` on a model not saved: with no id, its logs would belong to nothing. |
| `loggerContext()` | Implemented by the model: what every log it writes carries (`{ attempt: 1 }` for an attempt), never a link, a name or a folder. A model that includes `Loggable` without it raises a `DeclarationError` as it includes it. |

A **log** is the logging library's `Log` (`src/lib/logging/log.js`), a model stored in `logs`: `level`, `content` (the text, as written), `context`, `at` and `registeredAt` (ISO 8601), and its owner, `loggableType` (the owner's store) and `loggableId`, both `null` for none. It knows nothing about jobs or stages: the writer decides what goes in the context (`{ stage: 'fetch' }`). A `Log` is built without a vault; only a `DatabaseStore` saves one ([pipeline.md › Logging](pipeline.md#logging)).

What may be logged stays the writer's rule ([SE-5](../requirements/non-functional-requirements.md#se-5)): a kept log keeps its content and context as written.

## Notice

Something YoLeo tells the reader about: what happened while they were away ([UC51](../requirements/use-cases.md#uc51) – [UC54](../requirements/use-cases.md#uc54)). The background records one as work ends (a download sent or failed, downloads left waiting, the cloud out of reach, a document nearing 50 days, the access reMarkable withdrew). Saving it publishes `Notice.Events.NoticeCreated` (`notices.created`, every attribute; [Events](#events)), so the open pages show it on top. The pages list, mark read and remove notices themselves, through the Notices page managers ([managers.md](managers.md#the-notices-managers)): no event goes to the background for them, and other open pages see the change when they open again (decided with Alberto, 8 Dec 2026). Marking read and removing publish nothing, but, as for any model that publishes events, they need a publisher set in the page too.

| Attribute | |
|---|---|
| `kind` | Required, one of `NOTICE_KINDS`: `onYourRemarkable`, `failed`, `downloadsWaiting`, `connection`, `nearing50Days`, `accessWithdrawn`. |
| `title` | Required: one line, in the background's words. |
| `message` | Required: what happened, in full. |
| `at` | Required: when it happened, ISO 8601. |
| `read` | `false` until the reader opens it or marks it read. |

What a notice is about (a download, a document on the reMarkable) is not kept yet. It comes later as one association that can point at any of them (Alberto, 9 Dec 2026).

```js
const notices = await Notice.newestFirst()   // every notice, newest first
await notices[0].markRead()
await notices[0].destroy()
```

A title or a message may hold a document's name: never logged ([SE-5](../requirements/non-functional-requirements.md#se-5)).

## Not yet

`create`, ordering and paging (with the history list), callbacks, encryption, translations of the errors. Each comes with the ticket that needs it.
