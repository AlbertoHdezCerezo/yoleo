# Models

How YoLeo's data models are built: the `BaseModel` base class, the declarations a model uses to say what it holds, how it validates its values, and how it is kept in the vault. Tickets: [#122](https://github.com/AlbertoHdezCerezo/yoleo/issues/122) (attributes and validations) and [#144](https://github.com/AlbertoHdezCerezo/yoleo/issues/144) (persistence).

## Models in YoLeo

The design follows Rails. A **model** holds business data and the rules about it: an Account, the Configuration, a Download. Each has a small responsibility, and it acts as a form object: it can hold invalid values, it validates them on request, and it is saved once valid. A **library** under `src/lib/` holds the mechanics that are not business data: talking to the reMarkable cloud, logging, the vault, rendering components. A model uses libraries; a library knows no model.

```
src/lib/model/
  base_model.js   BaseModel: the constructor, the attribute accessors, validate, errors, toObject, fromObject,
                  and persistence: useDatabase, find, search, save, destroy, draft
  mixins/model_definition_dsl.js
                  ModelDefinitionDsl: the DSL (storedIn, attribute, validates), which BaseModel extends itself with
  definition.js   ModelDefinition: what a model declares, and the rules a definition follows
  attribute.js    Attribute: one declared attribute and its built-in rules
  model_store.js  ModelStore: what a model asks of the vault
  saved_values.js SavedValues: a model's values as last read or saved, and which attributes changed since
  errors.js       ModelError, ArgumentError, ValidationError, PersistenceError
  index.js        what a model imports
```

`Attribute` is exported on its own too: events declare their fields with the same rules, so the rules live in one place.

The DSL, the per-class definition and the `DeclarationError` come from the declarations library, shared with stages and components (`docs/design/declarations.md`): `ModelDefinitionDsl` is built with `definitionDsl`, and `ModelDefinition` extends `BaseDefinition`.

## A model, start to finish

```js
import { BaseModel } from '../lib/model/index.js'

class Download extends BaseModel {
  static {
    this.attribute('link', String, { required: true })
    this.attribute('name', String, { required: true })
    this.attribute('status', String, { in: ['queued', 'running', 'succeeded'], default: 'queued' })
    this.attribute('attempts', Array)
    this.validates('nameHasNoSlash', { attribute: 'name' })
  }

  nameHasNoSlash () { return !this.name.includes('/') }
}

const download = new Download({ link: 'https://example.com/a.pdf', name: 'a/b' })
download.status     // 'queued' (the default)
download.validate() // false
download.errors     // [ValidationError { attribute: 'name', rule: 'nameHasNoSlash' }]
download.toObject() // { link: 'https://example.com/a.pdf', name: 'a/b', status: 'queued', attempts: [] }
```

## The declarations

In the model's `static {}` block, the same declaration style as a component's (see [components.md](components.md#the-declarations)):

| Declaration | What it does |
|---|---|
| `this.storedIn(name)` | The vault store the model's records live in, and an `id` attribute (see [Persistence](#persistence)). A model that is never stored does not declare it. |
| `this.attribute(name, type, { required, default, in })` | One attribute, read and written as `model.<name>`. `type` is `String`, `Number`, `Boolean`, `Array` or `Object`; times are ISO 8601 strings. `default` is a value, or a function for one built fresh each time; without it the attribute starts as `null`, or as `[]` for `Array` and `{}` for `Object`. `in` lists the allowed values (an enum). |
| `this.validates(...names, { attribute })` | Rules of the model's own, each an instance method named after the rule that returns `false` when the model breaks it. `attribute` says which attribute an error points at; without it the error is about the whole model. |

**Inheritance.** Each class's definition (`Model.definition`, a `ModelDefinition`) starts as a copy of its parent's, so a subclass adds attributes and rules without changing its parent.

**The definition is validated once,** the first time the model is built. A wrong declaration raises the declarations library's `DeclarationError`, whose `owner` is the model's name, naming the declaration in its message:

- an attribute declared twice;
- a type outside the list;
- a `default` outside `in` (a default function is called to check it);
- a validation with no instance method of its name.

## Building a model

`new Model(values)` sets each declared attribute from `values`, its default otherwise. A key the model does not declare raises an `ArgumentError` naming the model and the key, since a typo would otherwise be lost silently.

Each attribute is a getter and a setter on the instance (`download.status = 'running'`). Values are not validated on assignment: like a form object, a model can hold invalid values until it is validated.

## `validate()` and `errors`

`validate()` fills `errors` and returns whether it is empty. It runs, in order:

1. each attribute's built-in rules, attribute by attribute in declared order:
   - `required`: the value is not `null`, `undefined` or `''`;
   - `type`: the value is of the declared type (a finite number for `Number`, a plain object for `Object`);
   - `in`: the value is one of the allowed ones;
2. the model's own rules, in declared order.

An attribute that breaks `required` is not checked further, and the model's own rules pointing at it are skipped: they can rely on it being there. `type` and `in` accept a value that is not there (`null` or `undefined`) on an attribute that is not required.

Each error is a `ValidationError`, extending `ModelError`, with two fields of its own:

- `attribute`: the attribute it is attached to, `null` when it is about the whole model;
- `rule`: the rule broken, `'required'`, `'type'`, `'in'` or the name of one of the model's own.

Its `message` names the model, the attribute and the rule (`Download name: nameHasNoSlash`), never the value, which may be the user's (SE-5). `toObject()` gives the model, the attribute and the rule as plain data, and `ValidationError.fromObject()` builds the error back: an error's own fields do not survive a structured clone, so this is how errors cross the browser in an event (see [events.md](events.md#answers)). Errors are kept, not thrown. The rule names are what the UI will translate later ("the name can't contain /").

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
- `BaseModel.useDatabase(database)` sets the opened `Database` every stored model uses, once, where the background starts, like Rails' connection. Tests set a fresh one per test with `fake-indexeddb`.

Reading or writing a model before a database is set, or a model that declares no store, raises a `PersistenceError`.

### Reading

| Method | Returns |
|---|---|
| `Model.find(id)` | The model. A missing id raises the vault's `RecordNotFoundError`. |
| `Model.search(conditions = {})` | The models whose attributes equal every value in `conditions` (`{ status: 'running' }`); with none, every model in the store. A key the model does not declare raises an `ArgumentError`. |

`search` is equality only, on purpose: the design keeps it simple, not a query language. It reads every record and filters in memory; there are no indexes until a list needs them (PE-7). Models come back through `fromObject`, an instance of the class asked, without the keys the model no longer declares.

### Writing

- **Drafts.** `draft` is `true` for a model built with `new` that was never saved, and `false` once saved or when read with `find` or `search`, like Active Record's `new_record?`.
- **Validating before saving.** `validate()` says whether a model is valid without saving it. `save()` runs the same validations first: when they fail it writes nothing and returns `false`, with `errors` listing every broken rule as `ValidationError`s (each with its `attribute` and `rule`), as in Active Record. Otherwise it writes and returns `true`, with `errors` empty.
- **Saving a draft** gives it an id and puts the whole record in the store.
- **Saving a stored model** writes only the attributes changed since it was read or last saved, with the vault's `update`, in one transaction. The pipeline saving a download's status and the user changing another attribute of the same download each read it, change one attribute and save; writing the whole model would put back the value the other one changed. Values are compared as JSON, so an array changed in place (`attempts.push(…)`) counts as changed. Keys of the record the model no longer declares stay in the vault.
- **Destroying** deletes the record. A destroyed model cannot be saved again (`PersistenceError`): build a new one.

Vault errors (`StorageError`, `StorageFullError`, `RecordNotFoundError`) pass through unchanged; the managers turn them into events.

`ModelStore` (`model_store.js`) is what a model asks of the vault: it holds the database and the store's name, refuses to be built without either, and speaks in plain records. `SavedValues` (`saved_values.js`) holds a model's values as last read or saved and tells which attributes changed since.

## Errors

`src/lib/model/errors.js` has the library's errors, all extending `ModelError`. A wrong definition raises the declarations library's `DeclarationError` instead (`src/lib/declarations/errors.js`), the first time the model is built.

| Error | When |
|---|---|
| `ArgumentError` | A caller passes `new Model()` or `Model.search()` a key the model does not declare. |
| `ValidationError` | A value breaks a rule; kept in `errors` by `validate()`, never thrown. |
| `PersistenceError` | A model reads or writes the vault when no database is set or it declares no store, or a destroyed model is saved. |

## Not yet

Models inside models (a Download's attempts), `create`, ordering and paging (with the history list), callbacks, encryption, translations of the errors. Each comes with the ticket that needs it.
