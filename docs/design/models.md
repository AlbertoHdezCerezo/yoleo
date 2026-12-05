# Models

How YoLeo's data models are built: the `BaseModel` base class, the declarations a model uses to say what it holds, and how it validates its values. Ticket: [#122](https://github.com/AlbertoHdezCerezo/yoleo/issues/122). Storage (`find`, `search`, `save`, `destroy`) comes with the model persistence ticket, [#144](https://github.com/AlbertoHdezCerezo/yoleo/issues/144), which adds its section here.

## Models in YoLeo

The design follows Rails. A **model** holds business data and the rules about it: an Account, the Configuration, a Download. Each has a small responsibility, and it acts as a form object: it can hold invalid values, it validates them on request, and (with #144) it is saved once valid. A **library** under `src/lib/` holds the mechanics that are not business data: talking to the reMarkable cloud, logging, the vault, rendering components. A model uses libraries; a library knows no model.

```
src/lib/model/
  base_model.js   BaseModel: the DSL, the constructor, the attribute accessors, validate, errors, toObject, fromObject
  definition.js   ModelDefinition: what a model declares, and the rules a definition follows
  attribute.js    Attribute: one declared attribute and its built-in rules
  errors.js       ModelError, DeclarationError, ArgumentError, ValidationError
  index.js        what a model imports
```

`Attribute` is exported on its own too: events declare their fields with the same rules, so the rules live in one place.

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
| `this.attribute(name, type, { required, default, in })` | One attribute, read and written as `model.<name>`. `type` is `String`, `Number`, `Boolean`, `Array` or `Object`; times are ISO 8601 strings. `default` is a value, or a function for one built fresh each time; without it the attribute starts as `null`, or as `[]` for `Array` and `{}` for `Object`. `in` lists the allowed values (an enum). |
| `this.validates(...names, { attribute })` | Rules of the model's own, each an instance method named after the rule that returns `false` when the model breaks it. `attribute` says which attribute an error points at; without it the error is about the whole model. |

**Inheritance.** Each class's definition (`Model.definition`, a `ModelDefinition`) starts as a copy of its parent's, so a subclass adds attributes and rules without changing its parent.

**The definition is validated once,** the first time the model is built. A wrong declaration raises a `DeclarationError` naming the model and the declaration:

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

Its `message` names the model, the attribute and the rule (`Download name: nameHasNoSlash`), never the value, which may be the user's (SE-5). Errors are kept, not thrown. The rule names are what the UI will translate later ("the name can't contain /").

## `toObject()` and `fromObject()`

`toObject()` returns a plain object with every attribute by name, for the vault. `Model.fromObject(object)` builds the model back. Keys the model does not declare are left out, not refused: records outlive the code, and an older or newer version of YoLeo may have written them.

## Errors

`src/lib/model/errors.js` has the library's errors, all extending `ModelError`.

| Error | When |
|---|---|
| `DeclarationError` | A model's definition is wrong; raised the first time it is built. |
| `ArgumentError` | A caller passes `new Model()` a key the model does not declare. |
| `ValidationError` | A value breaks a rule; kept in `errors` by `validate()`, never thrown. |

## Not yet

Storage and ids (#144), models inside models (a Download's attempts), translations of the errors. Each comes with the ticket that needs it.
