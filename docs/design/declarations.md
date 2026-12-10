# Declarations

How YoLeo's libraries let a class declare itself in a `static {}` block, Rails-style: models (`docs/design/models.md`), pipeline stages (`docs/design/pipeline.md`), components (`docs/design/components.md`), GraphQL nodes and operations (`docs/design/remarkable-cloud.md`), kinds of file (`docs/design/files.md`), events (`docs/design/events.md`), and registries (`src/lib/registries/`; "Registration, stories and tests" in `docs/design/components.md`). Every one is built the same way, on `src/lib/declarations/`, so a new library writes only what it declares. A class that declares typed fields and rules of its own (a model, an event) also takes its fields, its validations and their errors from it. Tickets: [#213](https://github.com/AlbertoHdezCerezo/yoleo/issues/213) (the plumbing), [#214](https://github.com/AlbertoHdezCerezo/yoleo/issues/214) (fields and validations).

```
src/lib/declarations/
  index.js            what a library imports
  extend.js           extend(target, mixin): makes a mixin's members a class's static members, as Ruby's extend
  definition_dsl.js   definitionDsl(Definition, ...declarationSets): builds a library's DSL mixin
  base_definition.js  BaseDefinition: the owner, validate() once, raiseDslDeclarationErrorWith
  field_declaration.js FieldDeclaration: one declared field, shared by every instance, and its rules
  field.js            Field: one instance's field, its value and the rules it breaks
  validations.js      Validations: a definition's rules of its own, and running them on an instance
  validation_errors.js ValidationErrors: what a validation of a class's own reports into
  validation_error.js ValidationError: a rule an instance breaks
  mixins/validations_dsl.js
                      ValidationsDsl: the `validates` declaration, composed into a library's DSL
  errors.js           DeclarationError
  support.js          propertyDescriptorOf, duplicatesIn
```

## The three parts of a declared class

A library that declares its classes has three parts:

1. **A definition**, `<Thing>Definition`: everything a class declares, with `declare…` methods the DSL calls, getters the library reads, and `copy(owner)` for a subclass. When its declarations can be wrong, it extends `BaseDefinition` and puts its checks in `validateDeclarations()`.
2. **A DSL**, `<Thing>DefinitionDsl` in the `mixins/` folder next to its definition: the static methods a class calls in its `static {}` block, each writing into `this.definition`. It is built with `definitionDsl`, which adds the `definition` getter.
3. **A base class** that extends itself with the DSL (`extend`) and reads the definition to do its work.

```js
// definition.js
import { BaseDefinition } from '../declarations/index.js'

export class StageDefinition extends BaseDefinition {
  #name = null

  copy (owner) {
    const copy = new StageDefinition(owner)
    copy.#name = this.#name
    return copy
  }

  declareName (name) { this.#name = name }
  get name () { return this.#name }

  validateDeclarations () {
    if (!this.#name) this.raiseDslDeclarationErrorWith('has no name; declare it with this.named(name)')
  }
}

// mixins/stage_definition_dsl.js
export const StageDefinitionDsl = definitionDsl(StageDefinition, {
  named (name) { this.definition.declareName(name) }
})

// base_stage.js
export class BaseStage {
  static { extend(this, StageDefinitionDsl) }
}

// a stage
class CheckStage extends BaseStage {
  static { this.named('check') }
}
CheckStage.definition.name // 'check'
```

## `definitionDsl`, `extend` and `include`

`definitionDsl(Definition, ...declarationSets)` merges the declaration sets (plain objects of methods) into one mixin and adds the `definition` getter. The getter keeps one definition per class: the first class with the mixin (the base class) starts with `new Definition(Class)`, and each subclass with `parentDefinition.copy(Subclass)`, so a subclass adds to what it inherits without changing its parent. A member defined by two sets raises a `DeclarationError`, so composing sets never silently replaces a declaration.

`extend(target, mixin)` works like Ruby's `extend`: the mixin's members become the class's static members, copied with `Object.defineProperties` so its getters and setters stay getters and setters. A base class extends itself with its DSL in its own `static {}` block. (The name follows Ruby, not JavaScript's `extends`: a class still `extends` its parent and `extend`s itself with a DSL.)

`include(target, mixin)` works like Ruby's `include`: the mixin's members become the class's instance members, on its prototype, kept as getters and setters the same way. Then the mixin's `included(target)`, if it has one, is called with the class, to declare what the mixin needs in the class's definition (an association, a callback); `included` itself is not copied. A class includes a mixin in its `static {}` block: `include(this, Loggable)` gives a model `logger()` and `logStore()`, and declares its `logs` ([models.md › Loggable](models.md#loggable)).

Each library has its own DSL rather than one shared by all, because their declarations differ: a component's `validates` takes static rules that receive the render arguments, a GraphQL `field` is read from the cloud's answers, and a stage declares neither. A declaration a library does not use is not given to it.

## `BaseDefinition`

| Member | What it does |
|---|---|
| `owner` | The class the definition belongs to. |
| `validate()` | Runs `validateDeclarations()` until it passes once, then does nothing: a model calls it each time one is built, a pipeline each time one is built with the stage, the registry when it registers a component. |
| `validateDeclarations()` | The definition's own checks; none by default. |
| `ownerName` | The name errors give the owner: its class name. A component's definition answers its identifier once registered, since class names do not survive minification. |
| `raiseDslDeclarationErrorWith(message, { cause })` | Throws a `DeclarationError` whose `owner` is the `ownerName`, its message prefixed with it. Public, so the parts of a definition (its `FieldDeclaration`s, its `Validations`) and the library's own code (a pipeline finding two stages with one name) raise it too. |

The GraphQL definitions and the kinds of file's definition (`FileDefinition`) take their owner and copy like the others, but do not extend `BaseDefinition`: nothing about their declarations is checked yet.

## Fields and validations

Models and events declare typed fields and validations of their own, and report the rules an instance breaks as `ValidationError`s. They share these classes, so there is one set of rules and one error shape. The rules a field applies (`required`, `type`, `in`) are the validations library's ([validations.md](validations.md)).

```js
// definition.js
import { BaseDefinition, duplicatesIn, Validations } from '../declarations/index.js'

export class ModelDefinition extends BaseDefinition {
  #fieldDeclarations = []
  #validations = new Validations()

  declareField (fieldDeclaration) { this.#fieldDeclarations.push(fieldDeclaration) }
  declaresField (name) { return this.#fieldDeclarations.some(declaration => declaration.name === name) }
  get fieldDeclarations () { return this.#fieldDeclarations }
  get validations () { return this.#validations }   // what ValidationsDsl writes into

  async errorsFor (model) {
    const fieldErrors = this.#fieldDeclarations.flatMap(declaration => declaration.fieldOf(model).errors())
    return [...fieldErrors, ...await this.#validations.awaitErrorsFor(model)]
  }

  validateDeclarations () {
    // duplicatesIn over the names, then each declaration's own check
    this.#fieldDeclarations.forEach(declaration => declaration.validateDeclaration(this))
    this.#validations.validateDeclarations(this)
  }
}

// mixins/model_definition_dsl.js
export const ModelDefinitionDsl = definitionDsl(ModelDefinition, ValidationsDsl, {
  attribute (name, type, options) { this.definition.declareField(new FieldDeclaration(name, type, options)) }
})

// a model
class Download extends BaseModel {
  static {
    this.attribute('name', String, { required: true })
    this.validates('nameHasNoSlash')
  }

  nameHasNoSlash (errors) {
    if (this.name?.includes('/')) errors.add('name', 'nameHasNoSlash')
  }
}
```

| Class | What it is |
|---|---|
| `FieldDeclaration(name, type, { required, default, in, normalize })` | One declared field, shared by every instance. `type` is one of `ValueOfMatchingTypeRule.TYPES`: `String`, `Number`, `Boolean`, `Array` or `Object`. `initialValue` is its default (a function's result, built fresh each time), or `null`, `[]` for `Array` and `{}` for `Object`. `normalized(value)` passes a value through `normalize`, keeping `null` and `undefined` as they are; `initialValueFrom(values)` is the value an instance is built with, the given one or the initial one, normalised. `rules` are the validations library's rules its options declare: `ValueRequiredRule` when required, `ValueOfMatchingTypeRule`, and `ValueIncludedInSetRule` when it has `in`. `fieldOf(subject)` is the instance's `Field`. `validateDeclaration(definition)` refuses a type outside the list and a `default` outside `in`. |
| `Field(declaration, value)` | One instance's field, the value it holds checked against its declaration. `errors()` applies the declaration's rules: `required` alone when the value breaks it, since the others could only repeat that it is blank; otherwise `type` and `in`, in that order. `type` and `in` accept a value that is not there. |
| `Validations` | A definition's rules of its own, kept as the validations library's `CustomRule`s ([validations.md](validations.md#custom-rules)), each an instance method of the owner that reports the rules the instance breaks into the `ValidationErrors` it is given: `declare(names)`, `copy()`. `validateDeclarations(definition)` refuses a validation with no instance method of its name (looked up with `propertyDescriptorOf`, so no getter is read). `errorsFor(subject)` runs each in declared order; `awaitErrorsFor(subject)` does the same, awaiting each. |
| `ValidationErrors` | What a validation reports into: `add(field, rule)`, with `field` `null` for an error about the whole instance. |
| `ValidationsDsl` | A declaration set with `validates(...names)`, which writes into `this.definition.validations`. A library composes it into its DSL: `definitionDsl(ModelDefinition, ValidationsDsl, { … })`. |

A definition's `errorsFor(subject)` answers, in order:

1. each field's errors, field by field in declared order;
2. what the owner's own validations report, in declared order.

A validation of the owner's own decides which field an error is about, and runs whatever the fields' rules found: one about a field that may be blank guards it itself (`this.name?.includes('/')`), leaving the blank value to `required`.

Models await their validations (`awaitErrorsFor`), so a model's validation may be an async method that reads the vault ([models.md](models.md#rules-that-read-the-vault)); they run together and their errors keep the declared order. Events use `errorsFor`: an event is validated as it is built, synchronously, and none of its validations reads anything but its own fields.

Components do not use `ValidationsDsl`: their `validates` declares static rules that receive the render arguments and throw (see [components.md](components.md#validations-of-its-own)).

### `ValidationError`

A rule an instance breaks, kept, never thrown, so a plain value rather than an `Error`. It has two fields:

- `field`: the field it is attached to, `null` when it is about the whole instance;
- `rule`: the rule broken, `'required'`, `'type'`, `'in'` or the name of one of the owner's own validations.

It never holds the value, which may be the user's ([SE-5](../requirements/non-functional-requirements.md#se-5)). Whose instance broke it is known where it was found: a model's or an event's `errors`. `toObject()` answers its plain form, `{ field, rule }`, which events carry between the pages and the background; `ValidationError.fromObject(object)` builds it back.

## Errors

One `DeclarationError` for every library: a class's static block declares something wrong, or the class uses what it did not declare (a stage failing for a reason it did not declare). Its `owner` field names the class (its `ownerName`); its message names the class and the declaration, never a value that is the user's ([SE-5](../requirements/non-functional-requirements.md#se-5)). A library's other errors (`ArgumentError`, `PersistenceError`, `StageFailure`, `AttributeError`, …) stay in its own `errors.js`.

## Helpers

- `propertyDescriptorOf(object, name)` looks a property up the prototype chain without reading it, so a check that a rule or an action is a method of the class never calls a getter on a prototype.
- `duplicatesIn(values)` answers each value that appears more than once, for the "declared twice" checks.
