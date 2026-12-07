# Models

How YoLeo's data models are built: the `BaseModel` base class, the declarations a model uses to say what it holds, how it validates its values, and how it is kept in the vault. Tickets: [#122](https://github.com/AlbertoHdezCerezo/yoleo/issues/122) (attributes and validations), [#144](https://github.com/AlbertoHdezCerezo/yoleo/issues/144) (persistence) [#161](https://github.com/AlbertoHdezCerezo/yoleo/issues/161) (the Account model), [#168](https://github.com/AlbertoHdezCerezo/yoleo/issues/168) (the DownloadConfiguration model) and [#214](https://github.com/AlbertoHdezCerezo/yoleo/issues/214) (fields and validations shared with events).

## Models in YoLeo

The design follows Rails. A **model** holds business data and the rules about it: an Account, the DownloadConfiguration, a Download. Each has a small responsibility, and it acts as a form object: it can hold invalid values, it validates them on request, and it is saved once valid. A **library** under `src/lib/` holds the mechanics that are not business data: talking to the reMarkable cloud, logging, the vault, rendering components. A model uses libraries; a library knows no model.

```
src/lib/model/
  base_model.js   BaseModel: the constructor, the attribute accessors, validate, errors, toObject, fromObject,
                  and persistence: useDatabase, find, search, save, destroy, draft
  mixins/model_definition_dsl.js
                  ModelDefinitionDsl: the DSL (storedIn, attribute, validates), which BaseModel extends itself with
  definition.js   ModelDefinition: what a model declares, and the rules a definition follows
  model_store.js  ModelStore: what a model asks of the vault
  saved_values.js SavedValues: a model's values as last read or saved, and which attributes changed since
  errors.js       ModelError, ArgumentError, PersistenceError
  index.js        what a model imports
```

The DSL, the per-class definition, the attributes, the validations and their errors come from the declarations library, shared with stages, components and events (`docs/design/declarations.md`): `ModelDefinitionDsl` is built with `definitionDsl(ModelDefinition, ValidationsDsl, { storedIn, attribute })`, and `ModelDefinition` extends `BaseDefinition`. A model's attributes are the library's `Field`s, kept in a `Fields`; its own rules are kept in a `ValidationRules`; a broken rule is a `ValidationError`; a wrong declaration raises a `DeclarationError`. Events declare their fields and rules with the same classes, so the rules and the error shape live in one place.

## A model, start to finish

```js
import { BaseModel } from '../lib/model/index.js'

class Download extends BaseModel {
  static {
    this.attribute('link', String, { required: true })
    this.attribute('name', String, { required: true })
    this.attribute('status', String, { in: ['queued', 'running', 'succeeded'], default: 'queued' })
    this.attribute('attempts', Array)
    this.validates('nameHasNoSlash', { field: 'name' })
  }

  nameHasNoSlash () { return !this.name.includes('/') }
}

const download = new Download({ link: 'https://example.com/a.pdf', name: 'a/b' })
download.status     // 'queued' (the default)
await download.validate() // false
download.errors     // [ValidationError { owner: 'Download', field: 'name', rule: 'nameHasNoSlash' }]
download.toObject() // { link: 'https://example.com/a.pdf', name: 'a/b', status: 'queued', attempts: [] }
```

## The declarations

In the model's `static {}` block, the same declaration style as a component's (see [components.md](components.md#the-declarations)):

| Declaration | What it does |
|---|---|
| `this.storedIn(name)` | The vault store the model's records live in, and an `id` attribute (see [Persistence](#persistence)). A model that is never stored does not declare it. |
| `this.attribute(name, type, { required, default, in, normalize })` | One attribute (a `Field`), read and written as `model.<name>`. `type` is `String`, `Number`, `Boolean`, `Array` or `Object`; times are ISO 8601 strings. `default` is a value, or a function for one built fresh each time; without it the attribute starts as `null`, or as `[]` for `Array` and `{}` for `Object`. `in` lists the allowed values (an enum). `normalize` turns each value set into the one kept (see [Normalising](#normalising)). |
| `this.validates(...names, { field })` | Rules of the model's own, each an instance method named after the rule that returns `false` when the model breaks it, or an async method that resolves to `false` (see [Rules that read the vault](#rules-that-read-the-vault)). `field` names the attribute an error points at; without it the error is about the whole model. From the declarations library's `ValidationsDsl`. |

**Inheritance.** Each class's definition (`Model.definition`, a `ModelDefinition`) starts as a copy of its parent's, so a subclass adds attributes and rules without changing its parent.

**The definition is validated once,** the first time the model is built. A wrong declaration raises the declarations library's `DeclarationError`, whose `owner` is the model's name, naming the declaration in its message:

- an attribute declared twice;
- a type outside the list;
- a `default` outside `in` (a default function is called to check it);
- a validation with no instance method of its name.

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

`await validate()` fills `errors` and returns whether it is empty. It is async, so a rule can read the vault. The definition's `errorsFor(model)` asks its `ValidationRules` (`awaitErrorsFor`), which runs, in order:

1. each attribute's built-in rules, attribute by attribute in declared order:
   - `required`: the value is not `null`, `undefined` or `''`;
   - `type`: the value is of the declared type (a finite number for `Number`, a plain object for `Object`);
   - `in`: the value is one of the allowed ones;
2. the model's own rules, in declared order, each awaited.

An attribute that breaks `required` is not checked further, and the model's own rules pointing at it are skipped: they can rely on it being there. `type` and `in` accept a value that is not there (`null` or `undefined`) on an attribute that is not required.

### Rules that read the vault

Every rule about a model's values is a rule of its own, declared with `validates`, even one that compares the model with other stored records, such as "a website has at most one configuration". Such a rule is an async method; `validate()` awaits it, and `save()` returns `false` with the rule in `errors` like any other. The model's own rules run together and their errors keep the declared order.

```js
class DownloadConfiguration extends BaseModel {
  static {
    this.storedIn('downloadConfigurations')
    this.attribute('site', String)
    this.validates('siteIsUnique', { field: 'site' })
  }

  async siteIsUnique () {
    const matching = await DownloadConfiguration.search({ site: this.site })
    return matching.every(configuration => configuration.id === this.id)
  }
}
```

A model throws a `DomainError` only for a move that is not saving its values, such as destroying the default configuration or connecting a second account: there are no values to list errors about.

Each error is the declarations library's `ValidationError` (not a `ModelError`), with three fields of its own:

- `owner`: the model's name;
- `field`: the attribute it is attached to, `null` when it is about the whole model;
- `rule`: the rule broken, `'required'`, `'type'`, `'in'` or the name of one of the model's own.

Its `message` names the model, the attribute and the rule (`Download name: nameHasNoSlash`), never the value, which may be the user's ([SE-5](../requirements/non-functional-requirements.md#se-5)). Errors are kept, not thrown. The rule names are what the UI will translate later ("the name can't contain /"). `toObject()` gives an error's plain form, `{ owner, field, rule }`, and `ValidationError.fromObject()` builds it back (see [declarations.md](declarations.md#validationerror)).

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
- `BaseModel.useDatabase(database)` sets the `Database` every stored model uses, once, where the background starts, like Rails' connection. It also takes a promise of the database, still opening: each operation waits for it, and rejects with its `StorageError` when it cannot open ([background.md](background.md#a-database-that-is-still-opening)). Tests set a fresh one per test with `fake-indexeddb`.

Reading or writing a model before a database is set, or a model that declares no store, raises a `PersistenceError`.

### Reading

| Method | Returns |
|---|---|
| `Model.find(id)` | The model. A missing id raises the vault's `RecordNotFoundError`. |
| `Model.search(conditions = {})` | The models whose attributes equal every value in `conditions` (`{ status: 'running' }`); with none, every model in the store. A key the model does not declare raises an `ArgumentError`. |

`search` is equality only, on purpose: the design keeps it simple, not a query language. It reads every record and filters in memory; there are no indexes until a list needs them (PE-7). Models come back through `fromObject`, an instance of the class asked, without the keys the model no longer declares.

### Writing

- **Drafts.** `draft` is `true` for a model built with `new` that was never saved, and `false` once saved or when read with `find` or `search`, like Active Record's `new_record?`.
- **Validating before saving.** `await validate()` says whether a model is valid without saving it. `save()` runs the same validations first: when they fail it writes nothing and returns `false`, with `errors` listing every broken rule as `ValidationError`s (each with its `field` and `rule`), as in Active Record. Otherwise it writes and returns `true`, with `errors` empty.
- **Saving a draft** gives it an id and puts the whole record in the store.
- **Saving a stored model** writes only the attributes changed since it was read or last saved, with the vault's `update`, in one transaction. The pipeline saving a download's status and the user changing another attribute of the same download each read it, change one attribute and save; writing the whole model would put back the value the other one changed. Values are compared as JSON, so an array changed in place (`attempts.push(…)`) counts as changed. Keys of the record the model no longer declares stay in the vault.
- **Destroying** deletes the record. A destroyed model cannot be saved again (`PersistenceError`): build a new one.

Vault errors (`StorageError`, `StorageFullError`, `RecordNotFoundError`) pass through unchanged; the managers turn them into events.

`ModelStore` (`model_store.js`) is what a model asks of the vault: it holds the database and the store's name, refuses to be built without either, and speaks in plain records. `SavedValues` (`saved_values.js`) holds a model's values as last read or saved and tells which attributes changed since.

## Errors

`src/lib/model/errors.js` has the library's errors, all extending `ModelError`. A wrong definition raises the declarations library's `DeclarationError` instead (`src/lib/declarations/errors.js`), the first time the model is built, and a broken rule is the declarations library's `ValidationError`.

| Error | When |
|---|---|
| `ArgumentError` | A caller passes `new Model()` or `Model.search()` a key the model does not declare. |
| `PersistenceError` | A model reads or writes the vault when no database is set or it declares no store, or a destroyed model is saved. |

## The app's models

The models themselves live in `src/app/models/`, one file each, built on `BaseModel`. They hold the business rules and never talk to the reMarkable cloud: the managers do, then tell the model what happened, and rescue the model's errors into answers for the user.

```
src/app/models/
  account.js                 Account
  download_configuration.js  DownloadConfiguration
  job.js                     Job
  errors.js                  DomainError and each model's errors
```

`DomainError` is the base of the business errors a model throws: a request that breaks a rule of the domain, such as connecting a second account. It is not a `ModelError`, which is about the library's mechanics. Each model adds its own errors to `errors.js`. Like a `ValidationError`, a domain error's message never holds a value that is the user's, such as an e-mail address ([SE-5](../requirements/non-functional-requirements.md#se-5)).

| Error | Thrown by | When |
|---|---|---|
| `NoAccountError` | `Account.connected()` | No account is connected ([DL-15](../requirements/functional-requirements.md#dl-15)). |
| `AccountAlreadyConnectedError` | `Account.connect()` | An account is already in use ([PA-3](../requirements/functional-requirements.md#pa-3), [PA-6](../requirements/functional-requirements.md#pa-6)). |
| `AccountStateError` | `#loseAccess`, `#clear`, `#disconnect` | The account's status does not allow the move. |
| `DefaultDownloadConfigurationError` | `DownloadConfiguration#destroy()` | The default is asked to be destroyed. |

## Account

The reMarkable account YoLeo is connected to ([UC1](../requirements/use-cases.md#uc1)–[UC4](../requirements/use-cases.md#uc4)). It holds what YoLeo shows about the connection, which account and since when ([PA-2](../requirements/functional-requirements.md#pa-2)), and the rules of connecting and disconnecting.

| Attribute | |
|---|---|
| `cloudAccountId` | Required. The cloud's stable id for the account, the user's `sub`: the same across reconnections. |
| `email` | Required. Shown to say which account; the user's, so never logged nor put in an error. |
| `status` | `connected` (the default), `accessLost` or `disconnected`. |
| `connectedAt` | Required. When it last connected, ISO 8601. |
| `accessLostAt`, `accessLostReason` | When and why the access was lost: `signed-out` or `another-account`, as the cloud library reports it. |

**Connecting is the browser's sign-in.** With the web API, the user signs in at my.remarkable.com and the manager asks the cloud who is signed in ([remarkable-cloud.md](remarkable-cloud.md#connecting)); there is no pairing code, which belongs to the sync API later. The manager then calls `Account.connect({ cloudAccountId, email })` with the answer.

```js
const account = await Account.connect({ cloudAccountId: cloud.id, email: cloud.email })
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
| `Account.connect()` | no account in use | `connected` | `connectedAt`, the e-mail address refreshed; the access-lost time and reason forgotten |
| `#loseAccess(reason)` | `connected` | `accessLost` | `accessLostAt`, `accessLostReason` ([PA-5](../requirements/functional-requirements.md#pa-5)) |
| `#clear()` | `accessLost` | `disconnected` | nothing: when and why the access was lost stay ([PA-6](../requirements/functional-requirements.md#pa-6)) |
| `#disconnect()` | `connected` | `disconnected` | nothing ([PA-4](../requirements/functional-requirements.md#pa-4)) |

A move from any other status throws an `AccountStateError` and writes nothing. Each move saves the account and returns whether it was valid and written, like `save()`; `connect` returns the account, whose `errors` say why when it was not written.

**One account in use.** The account in use is the one connected or with its access lost; there is at most one ([PA-3](../requirements/functional-requirements.md#pa-3)). `connect` refuses with `AccountAlreadyConnectedError` while there is one, even when it is the same account: an account whose access was lost is cleared by the user before connecting again ([PA-6](../requirements/functional-requirements.md#pa-6)), so the withdrawal is never passed over in silence.

**Records are kept.** Disconnecting and clearing change the status; nothing destroys an account. The history points at its record, and `connect` reuses the record with the same `cloudAccountId`, so connecting the same account again brings its downloads back ([PA-7](../requirements/functional-requirements.md#pa-7)).

**Times.** `connect` and `loseAccess` take an optional `now` clock, as the pipeline does, so tests set the times.

Cancelling running downloads on disconnecting and telling the user are the managers'.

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

## Not yet

Models inside models (a Download's attempts), `create`, ordering and paging (with the history list), callbacks, encryption, translations of the errors. Each comes with the ticket that needs it.
