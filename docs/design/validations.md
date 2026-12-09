# Validations

How YoLeo checks a value against a rule: the rules a declared field applies to its value (`required`, `type`, `in`), and the rules of a class's own (`validates`). It lives in `src/lib/validations/` and imports nothing from the declarations library (`docs/design/declarations.md`), the models or the events.

A value rule only checks a value. It never knows whose value it is, which field holds it, nor how a broken rule is reported: there is no error in this library. The layer that knows the class and its fields (the declarations library's fields, a model's or an event's definition) runs the rules and turns the ones a value breaks into the errors it reports. A custom rule is a class's own: it names an instance method, and the method reports what the instance breaks into the error collector the caller gives it, so the error stays the caller's here too.

```
src/lib/validations/
  index.js                               what a library imports
  base_validation_rule.js                BaseValidationRule: a rule's name
  rules/value_required_rule.js           ValueRequiredRule: a value must be there
  rules/value_of_matching_type_rule.js   ValueOfMatchingTypeRule: a value must be of a type that survives the vault
  rules/value_included_in_set_rule.js    ValueIncludedInSetRule: a value must be one of a list
  rules/custom_rule.js                   CustomRule: a rule of a class's own, an instance method by name
  support.js                             isMissing (internal)
```

## Rules

Every rule extends `BaseValidationRule` and takes its settings in its constructor. A value rule answers whether a value keeps it:

| Member | What it does |
|---|---|
| `name` | The rule's name, by which a broken rule is reported (`'required'`, `'type'`, `'in'`). Given to `BaseValidationRule`'s constructor by each subclass. |
| `valueMatchesRuleConditions(value)` | Whether the value keeps the rule, a boolean. Written by each subclass. |

| Rule | `name` | Matches |
|---|---|---|
| `new ValueRequiredRule()` | `required` | anything but `null`, `undefined` and `''`. |
| `new ValueOfMatchingTypeRule(type)` | `type` | a value of `type`, as it survives the vault: a string for `String`, a finite number for `Number` (no `NaN` or `Infinity`), a boolean for `Boolean`, an array for `Array`, a plain object for `Object` (no array, date or class instance). `ValueOfMatchingTypeRule.TYPES` lists the five. |
| `new ValueIncludedInSetRule(allowed)` | `in` | one of the values in `allowed`. |

`ValueOfMatchingTypeRule` and `ValueIncludedInSetRule` match a value that is not there (`null` or `undefined`): whether it must be is `ValueRequiredRule`'s job. A blank `''` breaks `required`, and may break `type` or `in` too: the caller stops at a broken `required` (today's behaviour), so a required `Number` holding `''` reports `required` alone.

```js
new ValueRequiredRule().valueMatchesRuleConditions('')                       // false
new ValueOfMatchingTypeRule(Number).valueMatchesRuleConditions(Number.NaN)   // false
new ValueIncludedInSetRule(['queued', 'running']).valueMatchesRuleConditions('paused') // false
```

## Custom rules

`new CustomRule(methodName)` is a rule of a class's own, named after its method. It holds no field and checks no single value: `run(subject, errors)` calls `subject[methodName](errors)`, and the method reports each rule the instance breaks with `errors.add(field, rule)`, `field` being `null` for one about the whole instance. `run` returns what the method returns, so an async method's promise can be awaited. `errors` is the caller's collector; this library only says it has `add(field, rule)`.

```js
class Download {
  nameHasNoSlash (errors) {
    if (this.name?.includes('/')) errors.add('name', 'nameHasNoSlash')
  }
}

new CustomRule('nameHasNoSlash').run(download, errors) // errors.add('name', 'nameHasNoSlash') for 'a/b'
```

The library throws nothing.
