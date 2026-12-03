# Components

How YoLeo's UI components are built: the `Component` base class and the declarations (the DSL) a component uses to say what it is. Ticket: [#31](https://github.com/AlbertoHdezCerezo/yoleo/issues/31). Discovery and registration are [#32](https://github.com/AlbertoHdezCerezo/yoleo/issues/32).


## Layers

```
attributes/  one attribute of an element: HTML, ARIA, data, Stimulus (#29, #30)
html/        one element: HtmlTag, ClassList and the lit-html directives (#29)
component/   components (#31)
```

A layer uses only the layers below it.

`component/` separates what a component **declares** from how it **renders**:

```
mixins/stimulus_controller_definition_dsl.js  the DSL, a mixin: this.value(), this.variants(), … each write into the class's definition
definition.js                                 ComponentDefinition: what a component declares, and the rules a definition follows
variant_definition.js                         one variant: its keys, their classes and its default
render_arguments.js                           ComponentRenderArguments: a caller's render() arguments, validated against the definition
slots.js                                      slotsFor(): the slots a component reads as this.slots, typed slots rendered as their component
stimulus_attributes.js                        ComponentStimulusAttributes: this.stimulus, the Stimulus attributes of a template's elements
component.js                                  Component: reads its definition, renders itself, and keeps its element up to date
```

`Component` extends Stimulus's `Controller`, with the DSL attached as a mixin of static members (`StimulusControllerDefinitionDsl`). Each class has its own definition, which starts as a copy of its parent's. The DSL only writes the definition; `Component.render()` reads it, together with the caller's validated render arguments, to build the element. Stimulus reads the values and targets from the definition too. A component never writes an attribute string by hand: it declares attributes, and `render()` builds them through the attribute classes, which validate every name and value.

## A component, start to finish

A component is a class that extends `Component`. Everything about it is declared in a `static {}` block. The class body holds its `template()` and its own methods, including one per action.

```js
// src/components/common/button_controller.js → identifier "yo-common--button" (#32)
import { Component, html, StimulusValueTypes } from '../../lib/ui_framework/index.js'
import Icon from './icon_controller.js'

export default class Button extends Component {
  static {
    this.defaultTag('button', { allowed: ['button', 'a'] })

    this.variants('variant', {
      default: 'tw:bg-surface tw:text-ink',
      primary: 'tw:bg-ink tw:text-on-ink'
    }, { default: 'default' })
    this.variants('size', {
      small: 'tw:h-7 tw:px-2 tw:text-xs tw:shadow-hard-sm',
      medium: 'tw:h-9 tw:px-3 tw:text-sm tw:shadow-hard'
    }, { default: 'medium' })
    this.variants('busy', { false: '', true: 'tw:cursor-progress tw:opacity-60' }, { default: false })

    this.value('count', StimulusValueTypes.Number)
    this.rendersOne('default', { required: true })
    this.rendersOne('leadingVisual', { component: Icon })

    this.classes('tw:inline-flex tw:items-center tw:gap-2 tw:border tw:border-edge tw:font-ui ' +
      'tw:data-[busy=true]:shadow-none')
    this.attribute({ type: ({ tag }) => (tag === 'button' ? 'button' : null) })
    this.aria({ busy: ({ busy }) => busy })

    this.actions({ press: 'click' })
  }

  template () {
    return html`${this.slots.leadingVisual}<span>${this.slots.default}</span>`
  }

  press (event) {
    // the press action's own method: runs before the caller's (see "Actions")
  }
}
```

A parent places it in its own template:

```js
Button.render({
  variant: 'primary',
  busy: false,
  classes: { 'tw:w-full': true },
  aria: { describedby: 'download-checks' },
  slots: { default: 'Download', leadingVisual: { values: { name: 'download' } } },
  actions: { press: this.boundMethodToChildComponent('start') }
})
```

Once connected, with its generated id and its template inside:

```html
<button id="yo-common--button-1" class="tw:inline-flex … tw:bg-ink tw:text-on-ink tw:h-9 … tw:w-full" type="button"
        aria-busy="false" aria-describedby="download-checks"
        data-variant="primary" data-size="medium" data-busy="false"
        data-component="common--button" data-controller="yo-common--button"
        data-yo-common--button-variant-value="primary" data-yo-common--button-size-value="medium"
        data-yo-common--button-busy-value="false"
        data-action="click->yo-common--button#press click->yo-downloads--new-download#start">
  <svg …></svg><span>Download</span>
</button>
```

## The declarations

| Declaration | What it does |
|---|---|
| `this.defaultTag(name, { allowed })` | The element the component renders as when the caller passes no `tag` (`div` without a declaration). With `allowed`, a caller's `tag` must be one of them, and so must the default. A component that relies on its element's behaviour (a button's keyboard handling) can't be turned into a `div` by accident. |
| `this.value(name, type, { default, in })` | A Stimulus value of one of the `StimulusValueTypes`, written into the DOM and read as `this.<name>Value`. Without `default`, it starts from the type's empty value (`''`, `0`, `false`, `[]`, `{}`). With `in`, only those values are accepted. |
| `this.prop(name)` | Data the parent hands down as a JS property, never written into the DOM (lists, objects, anything that must stay out of a web page's DOM). No type: only the name is validated. |
| `this.variants(name, { key: classes }, { default })` | A named choice that changes the look. It declares a value of that name limited to the keys, adds the chosen key's classes, and writes `data-<name>="<key>"` on the element. A yes/no variant has the keys `false` and `true`: the caller passes a boolean. |
| `this.classes(classes)` | The base classes on the element. Every option that changes the look is a variant: see "Styling with variants". |
| `this.attribute({ name: fixedOrFn })` | HTML attributes on the element, one key per attribute, the same shape as `render()`'s `attributes`. Calling it again adds keys or replaces them. |
| `this.aria({ name: fixedOrFn })` | ARIA attributes, keyed without `aria-`, the same shape as `render()`'s `aria`. |
| `this.data({ name: fixedOrFn })` | `data-*` attributes with camelCase keys, the same shape as `render()`'s `data`. |
| `this.target(name)` | An element inside the template, reached as `this.<name>Target`. |
| `this.rendersOne(name, { required, component })` | A slot for one part, as in ViewComponent; `default` is the main content. |
| `this.rendersMany(name, { required, component })` | A slot for a repeated part; with `required`, at least one. |
| `this.actions({ name: event or [events] })` | The actions a caller may hook into, each triggered by one or more events. Each one is a method of the component with the same name, which runs before the caller's methods. |
| `this.validates(...names)` | The component's own rules about its arguments, beyond what the declarations say (see "Validations of its own"). |

Functions in `attribute`, `aria` and `data` receive the component's render arguments (`ComponentRenderArguments`), which read every value, variant and prop by name (defaults filled in) and the rendered `tag`: `type: ({ tag }) => …`, `busy: ({ busy }) => busy`. There is no component instance yet when `render()` runs (it is static, and runs in the parent's template before the element exists), so the arguments are where the information is. Value, variant and prop names can't be the names the render arguments already use (`tag`, `classes`, `data`, …).

Once the component is connected, the same functions are called again on every update with the current values and the element's `id`, generated when the caller gave none: `` aria: { labelledby: ({ id }) => (id ? `${id}-heading` : null) } ``. In `render()`, `id` is the caller's, so a function that needs it handles it missing.

### Validations of its own

The declarations validate a caller's arguments one at a time. A rule that ties several together (a link needs an `href`, a button can't be inactive and loading at once) is a static method of the component, named after the rule and declared with `this.validates()`:

```js
static {
  this.validates('linkMustHaveAnHref', 'inactiveCannotBeLoading')
}

static linkMustHaveAnHref ({ tag, attributes }) { return tag !== 'a' || Boolean(attributes?.href) }
static inactiveCannotBeLoading ({ inactive, loading }) { return !(inactive && loading) }
```

Each rule receives the render arguments, like the declaration functions, and returns false when they break it. The rules run in `render()`, after the framework's own validations, and again on every update, since a value can change at runtime. A broken rule raises an `ArgumentError` naming the component and the rule: `yo-common--button: link must have an href`.

**Anything a component shows inside itself is a slot:** one part is `rendersOne`, a repeated part `rendersMany`, typed to its component when it is one. Values are for small settings of the component itself; props for data the parent hands down that is not rendered as content.

**Inheritance.** Each class's definition starts as a copy of its parent's, so `class DangerButton extends Button` adds to it without changing Button.

## Styling with variants

The look of a component is its base classes plus one class string per variant, nothing else:

- every option that changes the look is a variant, yes/no options included;
- base and variant strings use plain classes for the default look;
- a look that depends on a **second** option is written inside one option's string, behind that other option's data attribute: `tw:data-[font=ui]:leading-5` in a size, `tw:not-data-[variant=invisible]:shadow-hard` in a size;
- states set by the browser or by ARIA use Tailwind's variants the same way (`tw:hover:`, `tw:focus-visible:`, `tw:aria-selected:`);
- two classes for the same property are never both plain: a prefixed class comes later in Tailwind's CSS, so it wins whatever the order of the class attribute, and two prefixed classes for the same property never apply together (write their conditions so they exclude each other).

No loops or conditions build the look, so a component's whole appearance reads as a table.

## Rendering: `Component.render(arguments)`

Arguments: `tag`, `id`, any declared variant by name (yes/no ones as booleans), `values`, `props`, `classes`, `attributes`, `aria`, `data`, `slots` and `actions`.

`render()` builds one `HtmlTag` in layers and returns its lit-html template, so the component lives on that element and there is no wrapper:

1. **Identity, always inferred, never declared.** The identifier comes from the file path (#32: `src/components/common/button_controller.js` → `yo-common--button`). It is kept in the class's own definition, so a subclass never inherits its parent's: until the registry gives it one, rendering it raises a `DeclarationError` instead of rendering it as its parent. From it come `data-component="common--button"` and `data-controller`. A caller can't pass either.
2. **Declarations.** Base classes, the chosen variants' classes, conditional classes; attributes, ARIA and data; each variant's data attribute and value; the values the caller passed; the component's own actions.
3. **The caller's arguments, last.** Classes are merged, so the caller can add a class or switch one off (`{ 'tw:shadow-hard': false }`); the id, attributes, ARIA and data are added or replace the declared ones.

The caller's arguments, props and slots included, are handed over as one JS property on the element, `yoRenderArguments`, never as attributes. The component reads its props and slots there, and rebuilds its element from them (see "Updates").

`render()` returns the element empty: what goes inside it is the component's own `template()`, rendered once the component connects.

### Actions

A caller hooks a method of its own into an action: `actions: { press: this.boundMethodToChildComponent('start') }`. `this.boundMethodToChildComponent(name)` names one of the calling component's methods, validated to exist, together with its identifier. An action can run several methods, in order: `actions: { press: [this.boundMethodToChildComponent('validate'), this.boundMethodToChildComponent('start')] }`.

Every declared action is a method of the component with the same name (`press()` for `press`), and validating the definition refuses an action without one. That method is wired first, so the component acts before the caller (ignores a click while inactive, closes a menu), and the actions a component declares are always the ones it can run. Nothing more is declared for that: the framework infers it.

All actions end up in one `data-action`: each action's events in declared order, and on each event the component's own method first, then the caller's methods in the order passed.

## Inside a component

| Member | What it is |
|---|---|
| `template()` | What goes inside the element, rendered with lit-html when the component connects and every time it updates. Nothing by default. |
| `this.element` | Stimulus's own: the component's element. It always has an id: the caller's, or `<identifier>-<n>` (`yo-common--button-3`), set before the component renders whenever it has none, so the template can point at it and at ids built from it (`` `${this.element.id}-tooltip` ``). |
| `this.<name>Value`, `this.<name>Target` | Stimulus's own, from the declared values, variants and targets. |
| `this.props` | The props the caller passed (`{}` when none). |
| `this.slots` | Every declared slot by name (see below). |
| `this.htmlTag(name, options)` | An `HtmlTag` for an element inside the template, with the same options as `HtmlTag.from` (`id`, `classes`, `attributes`, `aria`, `data`, `stimulus`). |
| `this.stimulus.target(name)`, `.action(event, method)`, `.param(name, value)` | Single Stimulus attributes for an element of the template, with this component's identifier, validated against its definition: a declared target, one of its methods. |
| `this.boundMethodToChildComponent(name)` | One of its methods, for a child's `actions` (see "Actions"). |

```js
template () {
  const toggle = this.htmlTag('button', {
    attributes: { type: 'button' },
    aria: { expanded: this.openValue, controls: 'panel' },
    stimulus: [this.stimulus.action('click', 'toggle')]
  })
  return html`${toggle.render(this.slots.summary)}`
}

toggle () { this.openValue = !this.openValue }
```

### Slots

`this.slots` has every declared slot by name, so a template never needs to know whether the caller filled one:

- an unfilled `rendersOne` is `undefined`, an unfilled `rendersMany` is `[]`;
- an untyped slot is what the caller passed: text, a template, anything lit renders;
- a slot typed to a component is that component rendered with the caller's options, placed as is (`${this.slots.leadingVisual}`). The caller can pass, as a shorthand, just text or a template, which becomes that component's `default` slot: `tooltip: 'Up to 100 MB'` is `tooltip: { slots: { default: 'Up to 100 MB' } }`;
- a typed slot also renders with extra options on top of the caller's, for what the component decides about its child: `` this.slots.tooltip.render({ id: `${this.element.id}-tooltip` }) ``, `item.render({ values: { selection } })`. Classes are merged (the extra ones last, so they can switch one off), values, props, attributes, ARIA, data and slots merged by key, each action's methods joined (the caller's first), and the rest replaced.

A typed slot's options are validated against its component when the component reads `this.slots`.

## Updates

A component keeps its element and its template up to date by itself:

- when a value or variant changes, whether the component set it (`this.openValue = true`) or the parent's re-render passed a new one;
- when the parent re-renders and passes new arguments (props, slots, classes, …).

Each update builds the element's layers again (the definition from the current values and props, then the caller's arguments), writes the attributes that differ from the element's, and renders `template()` again. lit-html changes only what changed inside. A value the component set survives a parent's re-render that passes the same value as before: the parent's re-render writes only what changed in its own template. Stimulus writes the values themselves (`data-…-value`), so updates never do.

A component can react to its own changes with Stimulus's callbacks, `<name>ValueChanged(value, previousValue)`, and with `propsChanged(props, previousProps)` for props:

```js
busyValueChanged (busy, wasBusy) {
  if (wasBusy && !busy) this.element.focus()   // give focus back once it is no longer busy
}
```

The framework needs the same callbacks, so it never relies on a component leaving them alone: when Stimulus creates the component, the framework wraps `connect`, `disconnect` and every value's `<name>ValueChanged`, defined by the component or not. The framework's part runs first, then the component's own code, so a callback always sees the element and the template already updated.

- **On connect**, Stimulus calls every `<name>ValueChanged` once with the starting value, before `connect()`. The first of them renders the component; `connect()` renders it when it has no values.
- **`propsChanged`** runs after the update when a prop was added, removed or replaced by another object. A changed item is passed as a new object; editing an object in place is not noticed.

## Errors

`src/lib/ui_framework/errors.js` has the framework's errors. Messages always name the component.

| Error | When | Examples |
|---|---|---|
| `DeclarationError` | A component's definition is wrong. The registry (#32) validates it when the component is registered, once its identifier is set: `Button.definition.validate()`. | a value, variant or prop declared twice · a variant default that is not one of its keys · a value default of the wrong type · an action with no method of its name · a validation with no static method of its name · reserved names: a value, variant or prop named after a render argument (`tag`, `classes`, …), a variant named after a framework data attribute (`component`, `controller`, `action`), an action named after a member of the framework (`element`, `connect`, `boundMethodToChildComponent`), a validation named after a static member of the framework (`render`, `definition`), a `data` key the framework writes (those three and the variants') · a default tag outside its allowed tags · an attribute, ARIA, data, target or event name the attribute classes refuse · a component rendered or validated before it is registered (it has no identifier yet) |
| `ArgumentError` | A caller passes something not declared, missing, of the wrong type or outside its allowed values; or a component's template asks for something its definition doesn't have. | an unknown variant, value, prop, slot or action · a rule of the component's own that the arguments or the current values break · a value of the wrong type · a variant key that is not declared · a required slot left empty · a tag that is not allowed · a `data` key the framework writes (`component`, `controller`, `action`, a variant's, or one starting with the identifier) · an attribute, ARIA or data value the attribute classes refuse · a typed slot's options its component refuses · `this.boundMethodToChildComponent()` or `this.stimulus.action()` naming a method the component doesn't have · `this.stimulus.target()` naming a target it doesn't declare · an element from `this.htmlTag()` the attribute classes refuse |

Validations run everywhere, production included, for now.

## Decisions

- **The definition is apart from the rendering.** The DSL only declares (`ComponentDefinition`); `Component` reads the definition and renders itself. The rules a definition follows live with it, and the validations of a caller's arguments in `ComponentRenderArguments`, so `Component` stays about rendering.
- **The component keeps its own element up to date.** A parent re-renders only when its own data changes; a component that changes a value of its own rebuilds its element and template itself, from the same layers `render()` uses.
- **No wrapper element.** The component lives on the element `render()` returns, so the DOM, the CSS and the accessibility tree have no extra boxes.
- **No custom elements.** Stimulus controllers on plain elements, rendered with lit-html (design principle P7).
- **Stimulus actions instead of event listeners.** Behaviour is wired in `data-action`, where it can be read, combined and validated; nothing is added in `connect()` that has to be removed in `disconnect()`.
- **Explicit class overrides.** A caller's classes are merged last and can switch a class off; adding `tw:p-4` does not remove `tw:p-2`.
- **Props untyped.** Values are typed because Stimulus writes them into the DOM; props stay in JS, so only their names are validated.
- **Everything that can be inferred is.** The identifier, `data-component`, `data-controller`, value attributes and action descriptors are written by the framework from the declarations.
