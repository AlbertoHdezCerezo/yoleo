# Declarations

How YoLeo's libraries let a class declare itself in a `static {}` block, Rails-style: models (`docs/design/models.md`), pipeline stages (`docs/design/pipeline.md`), components (`docs/design/components.md`), GraphQL nodes and operations (`docs/design/remarkable-cloud.md`), and events (`docs/design/events.md`). Every one is built the same way, on `src/lib/declarations/`, so a new library writes only what it declares. Ticket: [#213](https://github.com/AlbertoHdezCerezo/yoleo/issues/213).

```
src/lib/declarations/
  index.js            what a library imports
  extend.js           extend(target, mixin): makes a mixin's members a class's static members, as Ruby's extend
  definition_dsl.js   definitionDsl(Definition, ...declarationSets): builds a library's DSL mixin
  base_definition.js  BaseDefinition: the owner, validate() once, raiseDslDeclarationErrorWith
  errors.js           DeclarationsError, DeclarationError
  support.js          propertyDescriptorOf, duplicatesIn
```

## The three parts of a declared class

A library that declares its classes has three parts:

1. **A definition**, `<Thing>Definition`: everything a class declares, with `declare…` methods the DSL calls, getters the library reads, and `copy(owner)` for a subclass. When its declarations can be wrong, it extends `BaseDefinition` and puts its checks in `validateDeclarations()`.
2. **A DSL**, `<Thing>DefinitionDsl` in the library's `mixins/` folder: the static methods a class calls in its `static {}` block, each writing into `this.definition`. It is built with `definitionDsl`, which adds the `definition` getter.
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

## `definitionDsl` and `extend`

`definitionDsl(Definition, ...declarationSets)` merges the declaration sets (plain objects of methods) into one mixin and adds the `definition` getter. The getter keeps one definition per class: the first class with the mixin (the base class) starts with `new Definition(Class)`, and each subclass with `parentDefinition.copy(Subclass)`, so a subclass adds to what it inherits without changing its parent. A member defined by two sets raises a `DeclarationError`, so composing sets never silently replaces a declaration.

`extend(target, mixin)` works like Ruby's `extend`: the mixin's members become the class's static members, copied with `Object.defineProperties` so its getters and setters stay getters and setters. A base class extends itself with its DSL in its own `static {}` block. (The name follows Ruby, not JavaScript's `extends`: a class still `extends` its parent and `extend`s itself with a DSL.)

Each library has its own DSL rather than one shared by all, because their declarations differ: a component's `validates` takes static rules that receive the render arguments, a GraphQL `field` is read from the cloud's answers, and a stage declares neither. A declaration a library does not use is not given to it.

## `BaseDefinition`

| Member | What it does |
|---|---|
| `owner` | The class the definition belongs to. |
| `validate()` | Runs `validateDeclarations()` until it passes once, then does nothing: a model calls it each time one is built, a pipeline each time one is built with the stage, the registry when it registers a component. |
| `validateDeclarations()` | The definition's own checks; none by default. |
| `ownerName` | The name errors give the owner: its class name. A component's definition answers its identifier once registered, since class names do not survive minification. |
| `raiseDslDeclarationErrorWith(message, { cause })` | Throws a `DeclarationError` whose `owner` is the `ownerName`, its message prefixed with it. Public, so the parts of a definition (a model's attributes) and the library's own code (a pipeline finding two stages with one name) raise it too. |

The GraphQL definitions take their owner and copy like the others, but do not extend `BaseDefinition`: nothing about their declarations is checked yet.

## Errors

One `DeclarationError` for every library: a class's static block declares something wrong, or the class uses what it did not declare (a stage failing for a reason it did not declare). Its `owner` field names the class (its `ownerName`); its message names the class and the declaration, never a value that is the user's ([SE-5](../requirements/non-functional-requirements.md#se-5)). It extends `DeclarationsError`, the library's root. A library's other errors (`ArgumentError`, `PersistenceError`, `StageFailure`, `AttributeError`, …) stay in its own `errors.js`.

## Helpers

- `propertyDescriptorOf(object, name)` looks a property up the prototype chain without reading it, so a check that a rule or an action is a method of the class never calls a getter on a prototype.
- `duplicatesIn(values)` answers each value that appears more than once, for the "declared twice" checks.
