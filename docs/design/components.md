# Components

How YoLeo's UI components are built: the `BaseComponent` base class and the declarations (the DSL) a component uses to say what it is. Ticket: [#31](https://github.com/AlbertoHdezCerezo/yoleo/issues/31). Discovery and registration are [#32](https://github.com/AlbertoHdezCerezo/yoleo/issues/32) (see "Registration, stories and tests").

It covers the declarations and their validation, a component's own validations, `BaseComponent.render()`, the template with the tools it builds with and its slots, the id every component's element gets, and how a component keeps itself up to date.

## Layers

```
attributes/  one attribute of an element: HTML, ARIA, data, Stimulus (#29, #30)
html/        one element: HtmlTag, ClassList and the lit-html directives, all in lit/directives/ (#29)
component/   components (#31)
components/  the base components built on them, namespace Ui (see "Folders")
```

A layer uses only the layers below it, with one exception: `html/lit/directives/component_directive.js`, the directive that writes a component's element and writes it again when it changes, builds that element from `component/`. It sits with the other lit-html directives so that every directive is in one place.

`component/` separates what a component **declares** from how it **renders**:

```
mixins/component_definition_dsl.js            ComponentDefinitionDsl, the DSL, a mixin: this.value(), this.variants(), … each write into the class's definition
mixins/component_template_tools.js            what a template builds with, a mixin: this.htmlTag(), this.stimulus, this.boundMethodToChildComponent(), this.t()
definition.js                                 ComponentDefinition: what a component declares, and the rules a definition follows
variant_definition.js                         one variant: its keys, their classes and its default
render_arguments.js                           ComponentRenderArguments: a caller's render() arguments, validated against the definition; a template's `this`
slots/slot_declaration.js                     SlotDeclaration: one slot a component declares, which turns what a caller passes into its Slot
slots/slot.js                                 Slot: a slot of text or a template, as a template reads it: hasContent, render()
slots/component_slot.js                       ComponentSlot: a slot typed to a component, rendered with the caller's options and the template's
html_tag.js                                   componentHtmlTagFor(): a component's HtmlTag, built in layers from its definition and arguments
stimulus_attributes.js                        ComponentStimulusAttributes: this.stimulus, a template's Stimulus attributes
base_component.js                             BaseComponent: render() for a parent's template, and the live controller
```

`BaseComponent` extends Stimulus's `Controller`, with the DSL attached as a mixin of static members (`ComponentDefinitionDsl`, built with the declarations library's `definitionDsl`, which BaseComponent extends itself with through `extend`; see `docs/design/declarations.md`). Each class has its own definition, which starts as a copy of its parent's. The DSL only writes the definition; `BaseComponent.render()` reads it, together with the caller's validated render arguments, to build the element. Stimulus reads the values and targets from the definition too. A component never writes an attribute string by hand: it declares attributes, and `render()` builds them through the attribute classes, which validate every name and value.

## A component, start to finish

A component is a class that extends `BaseComponent`. Everything about it is declared in a `static {}` block. The class body holds its `static template()`, what goes inside its element, and its own methods, including one per action.

```js
// src/lib/ui_framework/components/button_component.js → identifier "yo-ui--button" (#32)
import { BaseComponent, html, nothing, StimulusValueTypes } from '../index.js'

export class ButtonComponent extends BaseComponent {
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

    this.classes('tw:inline-flex tw:items-center tw:gap-2 tw:border tw:border-edge tw:font-ui ' +
      'tw:data-[busy=true]:shadow-none')
    this.attribute({ type: ({ tag }) => (tag === 'button' ? 'button' : null) })
    this.aria({ busy: ({ busy }) => busy })

    this.actions({ press: 'click' })
  }

  static template () {
    return html`<span>${this.slots.default.render()}</span>${this.count > 0 ? html`<span>${this.count}</span>` : nothing}`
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
  slots: { default: 'Download' },
  actions: { press: this.boundMethodToChildComponent('start') }
})
```

```html
<button class="tw:inline-flex … tw:bg-ink tw:text-on-ink tw:h-9 … tw:w-full" type="button"
        aria-busy="false" aria-describedby="download-checks"
        data-variant="primary" data-size="medium" data-busy="false"
        data-component="ui--button" data-controller="yo-ui--button"
        data-yo-ui--button-variant-value="primary" data-yo-ui--button-size-value="medium"
        data-yo-ui--button-busy-value="false"
        data-action="click->yo-ui--button#press click->yo-downloads--new-download#start">
  <span>Download</span>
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
| `this.rendersOne(name, { required, component })` | A slot for one part, as in ViewComponent; `default` is the main content. Typed to a component, the caller passes that component's options and the template may add its own (see "Slots"). |
| `this.rendersMany(name, { required, component })` | A slot for a repeated part; with `required`, at least one. |
| `this.actions({ name: event or [events] })` | The actions a caller may hook into, each triggered by one or more events. Each one is a method of the component with the same name, which runs before the caller's methods. |
| `this.validates(...names)` | Rules of the component's own about its arguments, beyond what each declaration says (see "Validations of its own"). |

Functions in `attribute`, `aria` and `data` receive the component's render arguments (`ComponentRenderArguments`), which read every value, variant and prop by name (defaults filled in) and the rendered `tag`: `type: ({ tag }) => …`, `busy: ({ busy }) => busy`. There is no component instance yet when `render()` runs (it is static, and runs in the parent's template before the element exists), so the arguments are where the information is. The template reads the same object (see "The template"). Its `id` is the element's, always set (see "The id"). Value, variant and prop names can't be the names the render arguments already use (`tag`, `classes`, `data`, …).

**Anything a component shows inside itself is a slot:** one part is `rendersOne`, a repeated part `rendersMany`, typed to its component when it is one. Values are for small settings of the component itself; props for data the parent hands down that is not rendered as content.

**Inheritance.** Each class's definition starts as a copy of its parent's, so `class DangerButton extends Button` adds to it without changing Button.

### Validations of its own

The declarations validate a caller's arguments one at a time. A rule that ties several together (a link needs an `href`, a button can't be inactive and loading at once) is a static method of the component, named after the rule and declared with `this.validates()`:

```js
static {
  this.validates('linkMustHaveAnHref', 'inactiveCannotBeLoading')
}

static linkMustHaveAnHref ({ tag, attributes }) { return tag !== 'a' || Boolean(attributes?.href) }
static inactiveCannotBeLoading ({ inactive, loading }) { return !(inactive && loading) }
```

Each rule receives the render arguments, like the declaration functions: every value, variant and prop by name, the slots, the tag and the caller's arguments. It returns false when they break it. The rules run in `render()`, after the framework's own validations, and again whenever the component renders with values of its own, since a value can change at runtime. A broken rule raises an `ArgumentError` naming the component and the rule: `yo-ui--link: link must have an href`. When the value that breaks it is one the component set itself, there is no caller to raise to: see "When an update fails". A subclass inherits its parent's rules, and can declare more.

## Styling with variants

The look of a component is its base classes plus one class string per variant, nothing else:

- every option that changes the look is a variant, yes/no options included;
- base and variant strings use plain classes for the default look;
- a look that depends on a **second** option is written inside one option's string, behind that other option's data attribute: `tw:data-[font=ui]:leading-5` in a size, `tw:not-data-[variant=invisible]:shadow-hard` in a size;
- states set by the browser or by ARIA use Tailwind's variants the same way (`tw:hover:`, `tw:focus-visible:`, `tw:aria-selected:`);
- two classes for the same property are never both plain: a prefixed class comes later in Tailwind's CSS, so it wins whatever the order of the class attribute, and two prefixed classes for the same property never apply together (write their conditions so they exclude each other).

No loops or conditions build the look, so a component's whole appearance reads as a table.

## Rendering: `BaseComponent.render(arguments)`

Arguments: `tag`, `id`, any declared variant by name (yes/no ones as booleans), `values`, `props`, `classes`, `attributes`, `aria`, `data`, `slots` and `actions`.

`render()` builds one `HtmlTag` in layers and returns its lit-html template, so the component lives on that element and there is no wrapper. The parent's template only places that element, empty, with the component's directive on it; the directive writes its attributes and the template inside, and keeps them up to date (see "Updates"):

1. **Identity, always inferred, never declared.** The identifier comes from the file path (#32: `src/lib/ui_framework/components/button_component.js` → `yo-ui--button`). It is kept in the class's own definition, so a subclass never inherits its parent's: until the registry gives it one, rendering it raises a `DeclarationError` instead of rendering it as its parent. From it come `data-component="ui--button"` and `data-controller`. A caller can't pass either.
2. **Declarations.** Base classes, the chosen variants' classes; attributes, ARIA and data; each variant's data attribute and value; the values the caller passed; the component's own actions.
3. **The caller's arguments, last.** Classes are merged, so the caller can add a class or switch one off (`{ 'tw:shadow-hard': false }`); the id, attributes and data are added or replace the declared ones. ARIA too, except an id or token list (`labelledby`, `describedby`, `controls`, `owns`, `flowto`, `relevant`), whose values are joined to the declared ones; `null` removes an attribute.
4. **The template, inside.** The element is rendered with the component's `template()` inside it (see "The template").

Props and slots are never written as attributes: the template reads them.

### Actions

A caller hooks a method of its own into an action, in its template: `actions: { press: this.boundMethodToChildComponent('start') }`. `this.boundMethodToChildComponent(name)` names one of the calling component's methods, validated to exist, together with its identifier; the method runs on the live component when the event fires. An action can run several methods, in order: `actions: { press: [this.boundMethodToChildComponent('validate'), this.boundMethodToChildComponent('start')] }`.

Every declared action is a method of the component with the same name (`press()` for `press`), and validating the definition refuses an action without one. That method is wired first, so the component acts before the caller (ignores a click while inactive, closes a menu), and the actions a component declares are always the ones it can run. Nothing more is declared for that: the framework infers it.

All actions end up in one `data-action`: each action's events in declared order, and on each event the component's own method first, then the caller's methods in the order passed.

## The template

`static template()` returns what goes inside the component's element. It runs with `this` set to the component's render arguments, the same object the declaration functions receive, so it reads by name everything a caller can pass:

```js
static template () {
  return html`
    <h3 id="${this.id}-heading">${this.slots.heading.hasContent ? this.slots.heading.render() : this.download.title}</h3>
    ${this.open ? html`<ul>${this.slots.details.map(detail => html`<li>${detail.render()}</li>`)}</ul>` : nothing}`
}
```

| In the template | What it is |
|---|---|
| `this.<name>` | a value, variant or prop by name, with its default when the caller left it out |
| `this.slots` | every declared slot by name (see "Slots") |
| `this.id`, `this.tag` | the element's id and tag (see "The id") |
| `this.htmlTag(name, options)` | an `HtmlTag` for an element inside the template, with the options of `HtmlTag.from` (`id`, `classes`, `attributes`, `aria`, `data`, `stimulus`) |
| `this.stimulus.target(name)` · `.action(event, method, { target, options })` · `.param(name, value)` | single Stimulus attributes for an element of the template, with this component's identifier, validated against its definition: a declared target, one of its methods. An action can listen on `window` or `document` (`target`), with Stimulus's options (`capture`, `passive`, …): `this.stimulus.action('scroll', 'followAnchor', { target: 'window', options: ['capture'] })` |
| `this.boundMethodToChildComponent(name)` | one of the component's methods, for a child's `actions` (see "Actions") |
| `this.t(key, arguments)` | a text of the component's translations, in the page's language (see "Translations") |

The tools come from a mixin, `ComponentTemplateTools`, attached to the render arguments, as the DSL is attached to `BaseComponent`. They build what the template writes and validate it like everything else: an element or attribute the attribute classes refuse, a target the component doesn't declare or a method it doesn't have raise an `ArgumentError` naming the component. Their names are reserved (`t` too), and so are the render arguments' other members, `identifier`, `definition` and `withId`: no value, variant or prop can use them.

```js
static template () {
  const list = this.htmlTag('ul', { stimulus: [this.stimulus.target('list'), this.stimulus.action('keydown', 'move')] })
  return list.render(this.slots.items.map(item => html`<li>${item.render()}</li>`))
}
```

A component without a template renders an empty element.

**`this` is the render arguments, not the component.** A template is a function of the component's values, props and slots, and nothing else: it has no `this.element`, no targets and no `this.dispatch()`, which belong to the live component and its actions. State a template shows is a value, never a plain field, and a helper a template calls is a static method or a function of its module.

**One pass.** `render()` calls `template()`, so rendering a parent renders every component inside it, all the way down, in one synchronous lit render and before Stimulus connects anything. The content is there without Stimulus (a plain lit `render()` in a test or a story shows it); Stimulus only adds the behaviour: values, targets and actions. When a parent renders again, its children render again in place: lit updates what changed and keeps the elements, so their Stimulus controllers stay connected.

### The id

Every component's element has an id, so its template and its declarations can point at it and at ids built from it: `` aria: { describedby: ({ id }) => `${id}-hint` } ``, `` html`<p id="${this.id}-hint">…</p>` ``. It is the caller's, when the caller passes one. Otherwise the component's directive makes one on the first render, `<identifier>-<n>` (`yo-ui--field-3`), and keeps it while the element stays in its parent's template: the parent rendering again never changes it.

### Slots

`this.slots` has every declared slot by name, so a template never has to check whether one exists. The DSL declares each one as a `SlotDeclaration` (`component/slots/`), which turns what the caller passed into what the template reads:

- a `rendersOne` is a `Slot`, filled or not: `hasContent` says whether the caller passed something, and `render()` gives what the caller passed, or lit's `nothing` when empty. A template places it with `${this.slots.default.render()}` and checks it with `this.slots.heading.hasContent`, in a validation rule or an ARIA function too (`({ slots }) => slots.tooltip.hasContent ? … : null`);
- a `rendersMany` is an array of them, `[]` when unfilled: `this.slots.items.map(item => item.render())`, `this.slots.items.length`;
- a slot typed to a component is a `ComponentSlot`. The caller passes that component's options, or, as a shorthand, just text or a template, which becomes its `default` slot: `tooltip: 'Up to 100 MB'` is `tooltip: { slots: { default: 'Up to 100 MB' } }`. `render(extra)` renders the component with the caller's options and the template's extra ones on top, for what the component decides about its child: `` this.slots.tooltip.render({ id: `${this.id}-tooltip` }) ``, `item.render({ values: { selection: this.selection } })`. Classes are merged (the extra ones last, so they can switch one off); values, props, attributes, ARIA, data and slots are merged by key; each action's methods are joined, the caller's first; the rest is replaced. Empty, it renders `nothing`, so a template needs no check to place an optional one.

A slot is always placed with `.render()`, never as is. A parent passing its own slot on to a child passes `.render()` (`slots: { default: this.slots.title.render() }`); an empty one gives `nothing`, which leaves the child's slot empty too.

The extra options can complete what the caller passed, such as a part the child requires: the selection panel's caller passes the Menu's groups, and the panel's template adds the trigger (`this.slots.menu.render({ slots: { button: … } })`), which Menu requires. So a typed slot's options are validated whole only when the template renders it. A component with a filled typed slot runs its template once in its own `render()`, to validate them there: a caller's mistake then raises in the caller's `render()`, like any other, before anything is written, and "When an update fails" holds for the caller too. For that, the template renders a typed slot whatever the component's own values, never behind a condition on them (`this.open ? this.slots.menu.render(…) : nothing` would validate it only once the component opens itself, while lit writes the caller). The validation run has the caller's id, or a stand-in when the caller gives none. A typed slot the template never renders is never validated. Two templates render one behind a value they set themselves, so their caller's mistake shows only once that value changes: FormControl's `validation` once the field is touched, and TreeItem's `items` once it is expanded.

## Build from the components that exist

A template places components. It writes its own markup only for what no component draws: layout (a flex row around the parts, a decorative rule), a landmark, a live region, a native control or image (an `input`, an `img`), and a widget with a role of its own (see below). Before writing an element, look for a component that already draws it, among the base components (`src/lib/ui_framework/components/`) first:

| To show | Use |
|---|---|
| something pressed | `Button`, or `IconButton` for an icon alone |
| a way to somewhere | `Link`, or `Button` with `tag: 'a'` when it looks like a button |
| an icon | `Icon` (`small`, `medium` or `large`) |
| a heading, words, a small caps line | `Heading`, `Text`, `Eyebrow` |
| a count, a tag | `Counter`, `Label` |
| a download's, document's or notice's state | `ListItemDescription`, with its options from `StateLabel` (`src/lib/ui_framework/components/state_label.js`) |
| a person | `Avatar` |
| a name or a description on hover and focus | `Tooltip`, or the `tooltip` slot of Button and IconButton |
| waiting | `Spinner`, `Skeleton`, `ProgressBar` |
| nothing to show, a message | `Blankslate`, `InlineMessage`, `Banner`, `Toast` |

**Adapt the component; don't copy it.** Its slots take what it should hold (Button's `default` slot takes any content, an Avatar included), its variants choose its look, and the caller's `classes` add to its classes or switch its own off, a whole size at once included: `{ [BUTTON_SIZES.medium]: false, 'tw:w-full tw:h-14': true }`. ARIA the caller passes is added to the component's: an id list (`labelledby`, `describedby`) is joined to the component's ids, any other attribute replaces the component's value, and `null` removes it (`aria: { labelledby: …, describedby: null }`). NavRail's profile button is a Button made this way: invisible, the Avatar in its default slot, a square the rail's width, named by its label tooltip.

**Never borrow a component's look.** A component never puts another component's class constants (`BUTTON_CLASSES`, `BUTTON_VARIANTS`) on an element of its own: it renders that component. Only a base component of the same family shares them (IconButton shares Button's look). Naming a constant in the caller's `classes` to switch it off, as above, is adapting the component, not borrowing it.

**Text keeps its element.** Words a `label`, `legend`, `h1` or `dt` must hold are a `Text` (or `Eyebrow`) inside that element, the element carrying no type classes of its own, as Eyebrow's JSDoc shows with an `<h2>`.

**A missing look goes into the component.** When the component almost fits but lacks a size, a tone or a variant (a 13px Text, a 36px Avatar), add it there, with its spec and story, in a commit of its own (Icon's `large` size came with NavRail), rather than drawing a copy beside it. The line between the two: the caller's `classes` fit a component to one container (a Button filling the rail's width); a look drawn in more than one place, or named on the boards, is a size or variant of the component. NavRail's and TopBar's 36px Avatar, once an override in both, was such a look: it is now Avatar's `mediumLarge`.

Widgets with a role and keyboard behaviour of their own keep their own element: a tab (UnderlineNavTab, TopBarTab), a menu or tree item, a segmented option, a navigation item (NavRailItem), a form field's trigger (FolderPicker) and a list row's stretched title (ListItem). Even they place components inside: Icon, Counter, Tooltip.

## Select mode

Every list picks rows for a batch the same way, in every section and surface. A row never shows a checkbox at rest, on hover or on focus: rows are picked only in **select mode**.

- **The count bar.** Every list opens with a `ListCountBar` under its search: how many rows it shows ("5 downloads", "2 of 5 downloads" while a search or a filter is on). On a list that selects it ends with **Select**, which reads **Cancel** while selecting. The bar is not rendered while the list is loading or empty.
- **Starting.** Select starts select mode: the view sets List's `selecting`, which List passes to every row, and the focus moves to the first row's checkbox. Select becomes Cancel in place.
- **While selecting.** Every row shows its checkbox, whose label covers the row, so a click anywhere on it ticks; the checkbox is the row's only Tab stop. Nothing acts on one row alone: rows drop their trailing actions, their ⋯ menu, their title's open action and their open panel, and the section header drops its buttons and More menu (`SectionHeader` gets neither). Open details close: the Manager's detail pane says how many are selected, and the side panel's pinned document goes.
- **The panel.** `SelectionPanel` floats under the list from the start, at 0 selected: select all, the count, Cancel and Actions. Actions is unavailable at 0, and its tooltip says why. Unticking select all clears the selection without leaving select mode.
- **Search and filter** still work. A ticked row they hide is unticked, so the count is always what Actions acts on.
- **Leaving.** Cancel, in the count bar or the panel, Escape (once no menu or dialog is open), a batch action once it starts (after its confirmation, when it asks one), a change of section, or the last row leaving the list ends select mode. Nothing is kept: the checkboxes and the panel go, the rows' buttons come back, the status region says "Selection cancelled." and, when the panel held the focus, it goes to the count bar's button. After a batch, `BatchStatus` floats in the panel's place.

| List | Selects |
|---|---|
| Downloads | Yes: pause, resume, cancel downloads, send again, remove from the list. |
| Documents | Yes: move, trash, delete for good, remove from the list. |
| Configurations | Yes, the Sites list: delete, change the folder. The default configuration is not one of its rows. |
| Notices | No: its count bar shows the count alone. |

**What the section owns.** The components draw select mode; the section's component keeps it: whether it is selecting, the selected rows, and what ends it. It handles the count bar's `select` and `cancel` and the panel's `select-all`, `clear` and `cancel`; listens for Escape; puts the focus on the first row's checkbox when select mode starts; unticks the rows a search or a filter hides; closes open details; and passes `selecting` to `ListCountBar`, `List` and `SelectionPanel`, with the bar's button id (`${id}-button`) as the panel's `returnFocusId`.

## Updates

A component's element is written by one directive, which `render()` places on it (a tag with nothing but that `directive`) and lit keeps for as long as the element is in its parent's template. The directive writes the element's attributes and renders the template inside it, and does so again in two cases:

- **The parent renders again** and passes new arguments: new props, slots, classes, values.
- **One of the component's values changes.** The component sets it in an action (`this.openValue = true`), Stimulus writes the attribute and calls `openValueChanged`, and the framework has wrapped that callback (every value's, whether the component defines it or not) so the directive renders first. Then the component's own callback runs, with the element and the template already up to date.

lit changes only what changed, inside and on the element, and keeps the elements, so the Stimulus controllers of the component and of its children stay connected.

**The parent's changes win; its unchanged arguments keep the component's own state.** The directive keeps the current value of every value and variant:

- a value the parent changed since its previous render wins, and the directive writes its attribute;
- a value the parent passes as before keeps whatever the component set itself.

So a menu the user opened stays open when its parent renders again for another reason. Data flows down through arguments, and events flow up through actions: a child's event runs the parent's method, the parent changes a value of its own, renders again, and passes the child new arguments.

```js
class NewDownload extends BaseComponent {
  static {
    this.value('downloading', StimulusValueTypes.Boolean)
  }

  static template () {
    return Button.render({ busy: this.downloading, slots: { default: 'Download' }, actions: { press: this.boundMethodToChildComponent('start') } })
  }

  start () {
    this.downloadingValue = true   // NewDownload renders again: the button gets busy: true
  }
}
```

A component reacts to its own changes with Stimulus's `<name>ValueChanged(value, previousValue)`, and with `propsChanged(props, previousProps)` for props, which runs when the parent passes a prop that was added, removed or replaced by another object. A changed item is passed as a new object; editing an object in place is not noticed. Its actions and callbacks read the props the parent passed last as `this.props` (`start () { download(this.props.page) }`); its template reads them by name (`this.page`).

```js
busyValueChanged (busy, wasBusy) {
  if (wasBusy && !busy) this.element.focus()   // give focus back once it is no longer busy
}
```

**Only values re-render.** State a template shows is a value: changing a plain field of the component renders nothing. Stimulus calls a value's callback only when it changes, and once on connect, when nothing renders again (the element is already up to date).

**When an update fails.** A value the component sets itself can break one of its rules (`this.countValue = -1`), or make its template throw. Stimulus reports value changes from a MutationObserver, so there is no caller to raise the error to. The framework hands it to Stimulus's error handler, which logs it with the component's identifier, controller and element, as it does an error in an action, and the element keeps its last render: the directive builds the new attributes and content before writing any of them. The component's own `<name>ValueChanged` still runs. An error while the parent renders still raises there, in the parent's render.

**What starts over.** An element lit removes takes its component with it: a component inside a condition (`${this.open ? Details.render() : nothing}`) starts from its defaults when it comes back, and so does one whose tag or component changes in the same place. A list of components uses lit's `repeat()` with a key, so each element, and its state, follows its item when the list changes order.

## Translations

A component's words are not written in its template. They sit in a YAML file next to it, with its name (`base_layout.yml` next to `base_layout.js`), keyed by language, as ViewComponent's sidecar translations in Rails. The template prints them with `this.t()`, which reads that component's file only, in the page's language. Ticket: [#405](https://github.com/AlbertoHdezCerezo/yoleo/issues/405). Requirements: [PR-1](../requirements/functional-requirements.md#pr-1), [PR-2](../requirements/functional-requirements.md#pr-2), [CU-1](../requirements/non-functional-requirements.md#cu-1), [CU-3](../requirements/non-functional-requirements.md#cu-3).

```yaml
# src/app/components/configurations/site_configuration_row.yml
en:
  defaultName: Default
  formats:
    every: PDF and EPUB
  siteHasOne: "%{site} already has a configuration."
  sites:
    zero: No sites
    one: "%{count} site"
    other: "%{count} sites"
```

```js
import translations from './site_configuration_row.yml.js'

export class SiteConfigurationRowComponent extends BaseComponent {
  static {
    this.translations(translations)
  }

  static template () {
    return html`${this.t('formats.every')} · ${this.t('sites', { count: this.count })}`
  }
}
```

- **The file.** The top-level keys are languages, YoLeo's four (`en`, `de`, `fr`, `es`, [PR-2](../requirements/functional-requirements.md#pr-2)), English always. Under them, texts and groups of keys; a nested key is read dot-separated (`formats.every`). Every value is a text: quote one with a colon in it.
- **Arguments.** `%{name}` puts the argument of that name in the text: `this.t('siteHasOne', { site })`. A number is written in the language's conventions (`Intl.NumberFormat`, [CU-1](../requirements/non-functional-requirements.md#cu-1)): `1,234` in English, `1.234` in German.
- **Plurals.** A group whose keys are `Intl.PluralRules`' categories (`one`, `other`, and `two`, `few` or `many` where the language has them) is a plural: `count` picks its text, with the language's rules, and is itself an argument, `%{count}`. A `zero` key, which no language's rules give, is read for a count of 0 when the plural has it.
- **Fallback.** A text the page's language doesn't have is read in English, a plural with English's rules. A text English doesn't have either raises a `MissingTranslationError`; a plural given no `count`, or a text naming an argument not given, a `MissingArgumentError` (`src/lib/i18n/errors.js`). They raise in production too, as the framework's other errors do for now.
- **Outside a template**, in a static helper or the tab's title, the class answers the same: `BaseLayout.t('sections.downloads')`.
- **A subclass** reads its parent's file, as it reads the rest of its parent's definition, unless it declares its own: the three surfaces' layouts print `base_layout.yml`.
- **No culture-bound words** ([CU-3](../requirements/non-functional-requirements.md#cu-3)): no idioms, and no flag for a language.
- The product's name, YoLeo, is never translated.

### Compiled, not loaded

Neither Rspack (Extension.js), Vite (Storybook) nor Jest loads YAML. `scripts/registries.js`, which already runs before every build, every Storybook start and every Jest run (see "Registration, stories and tests"), also compiles every `*.yml` under `src/` into a module next to it, `<name>.yml.js`, which builds its `Translations` and which every toolchain imports as ordinary code. Compiling builds the `Translations` once, so a file that breaks a rule (no English, a language YoLeo doesn't speak, a value that isn't a text) fails the build with a `TranslationFileError` naming it, not the page. The compiled modules are not committed (`.gitignore`). In `npm run dev`, a changed file is compiled again at once. The parser, the `yaml` package, is a devDependency used only there (`src/lib/i18n/translation_files.js`, Node only): nothing of it reaches the bundle.

### The page's language

Components never receive the language: they read it from one page-wide setting, `I18n` (`src/lib/i18n/i18n.js`), as Rails reads `I18n.locale`.

```js
I18n.language                         // 'en' until the page sets another
I18n.languageFor(['de-AT', 'en-US'])  // 'de': the first of them YoLeo speaks, else 'en'
I18n.use('de')                        // tells every subscriber; an UnsupportedLanguageError for a language YoLeo doesn't speak
```

A template is synchronous, so the page sets the language before its first render: `startPage` uses the browser's languages, until the profile keeps one ([PR-1](../requirements/functional-requirements.md#pr-1), a later ticket). A change applies at once, without a restart. The layout follows `I18n` with its `language` value (`I18n.subscribe`): a change sets it, which renders the layout again, and a parent's render runs every child's template again (see "Updates"), so the whole page prints the new language in place. Every component keeps its state and its element. The layout also sets the document's `lang`, so screen readers read the page in its language. See [pages.md](pages.md#the-layouts).

A component that keeps a text in a value or a field would keep the old language: a template asks `this.t()` each time it renders, and never stores what it gets.

## Errors

`src/lib/ui_framework/errors.js` has the framework's errors; a wrong definition raises the declarations library's `DeclarationError` (`src/lib/declarations/errors.js`), whose `owner` is the component's identifier (its class name until it is registered). Messages always name the component.

| Error | When | Examples |
|---|---|---|
| `DeclarationError` | A component's definition is wrong. The registry (#32) validates it when the component is registered, once its identifier is set: `Button.definition.validate()`, which checks once. | a value, variant or prop declared twice · a variant default that is not one of its keys · a value default of the wrong type · an action with no method of its name · a validation with no static method of its name, or named after a static member of the framework (`render`, `identifier`) · reserved names: a value, variant or prop named after a render argument (`tag`, `classes`, …), a variant named after a framework data attribute (`component`, `controller`, `action`), an action named after a member of the framework (`element`, `connect`, `dispatch`, `props`), a value, variant or prop named after another member of the render arguments (`identifier`, `definition`, `htmlTag`, `stimulus`, `boundMethodToChildComponent`, `t`, `withId`), a `data` key the framework writes (those three and the variants') · a default tag outside its allowed tags · an attribute, ARIA, data, target or event name the attribute classes refuse · a component rendered or validated before it is registered (it has no identifier yet) |
| `ArgumentError` | A caller passes something not declared, missing, of the wrong type or outside its allowed values, or breaks one of the component's own rules; or a component's template asks for something its definition doesn't have. | a rule the component declared with `this.validates()` that the arguments break · an unknown variant, value, prop, slot or action · a value of the wrong type · a variant key that is not declared · a required slot left empty · a tag that is not allowed · a `data` key the framework writes (`component`, `controller`, `action`, a variant's, or one starting with the identifier) · an attribute, ARIA or data value the attribute classes refuse · a typed slot's options its component refuses · `this.boundMethodToChildComponent()` or `this.stimulus.action()` naming a method the component doesn't have · `this.stimulus.target()` naming a target it doesn't declare · an element from `this.htmlTag()` the attribute classes refuse · `this.t()` in a component that declares no translations |

Validations run everywhere, production included, for now.

## Folders

Components live under two roots, both declared in the components registry (see "Registration, stories and tests"):

- **`src/lib/ui_framework/components/`, the base components.** Building blocks with no area's words in them: Button, List, Log, UnderlineNav, DocumentThumbnail, SearchFilterBar. They are the namespace `Ui`: `button_component.js` is `yo-ui--button`, `Ui.Button`, and its stories are titled `Ui/Button`. They come with the framework: they import it (`../index.js`) and each other, never anything under `src/app/`.
- **`src/app/components/<area>/`, the application's components.** Each folder is a namespace, so it is part of every identifier inside it: `downloads/download_attempt_component.js` is `yo-downloads--download-attempt`, `Downloads.DownloadAttempt`, and its stories are titled `Downloads/DownloadAttempt`.

| Folder under `src/app/components/` | What goes in it |
|---|---|
| `layout/` | The application's frame, the same in every area: PanelFrame, ManagerPage, Section, NavRail, TopBar, SectionHeader, ListDetailLayout, AppFooter. |
| One per area | What only that area shows, named after it as the navigation rail names it, in snake_case: `new_download/`, `downloads/`, `documents/`, `notices/`, `configurations/`. Its parts serve every surface: one component serves the popup, the side panel and the Manager alike, and only its size or spacing changes between them. |
| One per flow outside the rail | The same for the screens the rail doesn't lead to: `profile/` (behind the avatar), `pairing/` (connecting YoLeo to a reMarkable account). |
| `surfaces/<surface>/` | Each surface's layout and its sections, which put the areas' parts together for that surface: `surfaces/manager/sections/downloads_section_component.js` is `yo-surfaces--manager--sections--downloads-section`. Each surface's `layout_component.js` (`Surfaces.Popup.Layout`, `Surfaces.SidePanel.Layout`, `Surfaces.Manager.Layout`) extends `BaseLayout` (`surfaces/base_layout.js`) ([pages.md](pages.md#the-layouts)). |

- A component that speaks an area's words (an attempt, a step, a configuration) goes in that area's folder. It moves to the base components only when a second area needs it, in a PR of its own.
- An area's or a surface's folder is created with its first component, not before.
- A child component a parent renders through a slot sits next to it and starts with its name (`log_line_component.js` next to `log_component.js`).
- Every application component sits in a folder: a file at the top of `src/app/components/` is left out of the index.
- The pages that load the components (their HTML and entry script) live in `src/app/initializers/`, not with the components.
- Tests mirror the folders: `test/lib/ui_framework/components/button.test.js`, `test/app/components/downloads/download_attempt.test.js`.

## Registration, stories and tests

Components are never listed by hand: adding one is adding its file. The components are a registry, a class extending `BaseRegistry` (`src/lib/registries/`) that declares which files it exports and from which root folders. `scripts/registries.js` declares every registry of the code base and writes an `index.js` for every folder under their roots, at any depth, and every toolchain imports it as ordinary code, since Rspack, Vite and Jest share no way of listing files. The index files are not committed; they are written on `npm install`, before every Jest run, when `extension.config.js` and `.storybook/main.js` load, and, in `npm run dev`, whenever a file or a folder is added or removed. The same script compiles the components' translation files (see "Translations").

```js
class ComponentsRegistry extends BaseRegistry {
  static {
    this.files('_component.js')                                       // the entry files: each exports one class named after it
    this.root('lib/ui_framework/components', { namespace: 'Ui' })   // under src/; its top-level files are Ui.Button, …
    this.root('app/components')                                       // without a namespace, its folders are the namespaces
  }
}
```

Every `<name>_component.js` exports its class under the file's name (`export class ProgressBarComponent`), the rule the managers and GraphQL operations follow too. A folder's index re-exports each entry file without the suffix (`ProgressBar`), and then each subfolder as a namespace named after it. Folders nest as deep as they need: `surfaces/manager/sections/downloads_section_component.js` is `Surfaces.Manager.Sections.DownloadsSection`. A folder with no entry file at any depth (`mixins/`) gets no index and is no namespace, and a file whose name doesn't end with the suffix (a story, `icons.js`) or starts with `base_` (a base class kept next to the others) is no entry.

```js
// src/app/components/index.js (written): its folders, then the roots with a namespace
export * as Downloads from './downloads/index.js'
export * as Layout from './layout/index.js'
export * as Ui from '../../lib/ui_framework/components/index.js'
// src/app/components/downloads/index.js (written): its entry files, by name without the suffix, then its subfolders
export { DownloadAttemptComponent as DownloadAttempt } from './download_attempt_component.js'
export { DownloadDetailComponent as DownloadDetail } from './download_detail_component.js'
```

A registry can declare more than one root folder, and one index still exports them all. A root without a namespace (`src/app/components/`) exports its folders as the namespaces at the top and leaves out any file at its top level. A root with a namespace (`src/lib/ui_framework/components/`, `Ui`) exports its top-level files under it, and the index of the root without a namespace re-exports it after its folders, as above.

A registry declares its files and at least one root, at most one of them without a namespace, and no namespace twice; otherwise writing it raises a `DeclarationError`. Two exports of one index can't share a name either: an entry file next to a folder of its name (`forms_component.js` and `forms/`), or a root's namespace next to a folder of that name, raises a `RegistryError` naming the folder and the names.

Components import the components they place from their files, never through an index, so there are no import cycles: `import { IconComponent } from './icon_component.js'` inside a namespace, `import { ButtonComponent } from '../../../lib/ui_framework/components/button_component.js'` from an area's folder. The index is what the popup, Storybook and Jest register. Child components a parent renders through a slot (`Ui.ProgressBarSegment`) are in the namespace too.

The popup (`src/app/initializers/popup.js`), Storybook (`.storybook/preview.js`, one Stimulus application for every story) and Jest (`mount()` in `test/support/components.js`) all register the same index with one function, `register()` in `src/lib/ui_framework/registry.js`:

```js
import * as Components from '../components/index.js'
register(Application.start(), Components)
```

It gives each component its identifier from its namespaces and name, which come from its path, joined by `--`: `Ui.ProgressBar` (`src/lib/ui_framework/components/progress_bar_component.js`) is `yo-ui--progress-bar`, `Downloads.DownloadAttempt` is `yo-downloads--download-attempt`, and `Surfaces.Manager.Sections.DownloadsSection` is `yo-surfaces--manager--sections--downloads-section`. Then it validates the definition (`definition.validate()`, a `DeclarationError` when it is wrong) and registers the component with Stimulus.

Behaviour several components share, but that is not a component, is an instance mixin in the namespace's `mixins/` folder (`src/lib/ui_framework/components/mixins/floating.js`, which keeps a popover next to its anchor). A component attaches it in its `static {}` block with `Object.defineProperties(this.prototype, Object.getOwnPropertyDescriptors(Floating))`. The registries only index `<name>_component.js` files, so a mixin is never registered, and its folder, holding no component, is no namespace.

A component's story sits next to it (`src/lib/ui_framework/components/button.stories.js`), and its test mirrors the source tree under `test/` (`test/lib/ui_framework/components/button.test.js`). Both place the component through `render()`, exactly as a parent's template does. Stories are built as "Stories" below says; a test mounts it:

```js
// a test: mount() (test/support/components.js) renders it in jsdom with every component registered,
// and resolves once it has connected; what it mounted is removed after each test
import { mount } from '../../../support/components.js'
const { element, component } = await mount(Button, { busy: true, slots: { default: 'Download' } })
component.countValue = 2   // the live component, for its values and actions
```

`test/lib/ui_framework/registry.test.js` registers every component in the index, so a declaration mistake fails `npm test` even in a component no story renders yet.

### Stories

A component's stories are where it is tried and judged without the extension, so every component's file reads the same way:

- **The default export** sets `parameters: { layout: 'fullscreen' }`. Each story draws its own padded page on the page colour, so nothing sits in a corner of the canvas.
- **Overview** comes first, as the preview: every variant and the component's main uses at a glance, in light and dark, each kind under a `group()` title (Variants, Sizes, In use).
- **Playground** comes next: `playground(Component, { args })` (`.storybook/playground.js`) gives a control for every variant and value, and for the tag when more than one is allowed. It reads them from the definition, with their defaults, so a new variant gets its control without touching the story. `args` sets starting values and other render arguments (`slots`, `classes`). `argTypes` overrides one control, for a value whose choices a validation rule limits rather than `in` (an icon's name); the rest of the inferred control, such as its category, is kept. `frame` shows the component on a surface of its own when it needs one (a count on an ink button).
- **One story per group** of variants or states (Variants, Sizes, States, In use, …). Each is a `showcase()` of `section()`s with a heading and one sentence saying what it shows. Every example carries a label naming the option or state (`example('Small · 16px', …)`): a row of them with `examples()`, or a stack with `column()` when they are wide (headings, paragraphs). Colour-dependent sections show light and dark side by side with `appearances()`.
- **Composition** stories (the component inside a heading, on a rail icon) use the real components it sits with. Plain markup stands in only for a component not on `main` yet, with a comment naming its ticket.
- **A story file holds its own data.** The models, words and helpers its stories use are written in the file itself, even when another story file needs the same: no module of fixtures shared between stories. A story is read on its own, so everything it shows is in front of the reader.

```js
import { playground } from '../../../../.storybook/playground.js'
import { appearances, example, examples, section, showcase } from '../../../../.storybook/showcase.js'

export default { title: 'Ui/Counter', parameters: { layout: 'fullscreen' } }

export const Overview = { render: () => showcase(section({ title: 'Counter', description: '…' }, appearances(appearance => …))) }
export const Playground = playground(Counter, { args: { count: 4 } })
export const Sizes = {
  render: () => showcase(section({ title: 'Sizes', description: 'Small for badges on icons, medium next to words.' },
    examples(example('Small · 16px', Counter.render({ size: 'small', values: { count: 4 } })),
      example('Medium · 20px', Counter.render({ values: { count: 4 } })))))
}
```

## Decisions

- **The definition is apart from the rendering.** The DSL only declares (`ComponentDefinition`); `BaseComponent` reads the definition and renders itself. The rules a definition follows live with it, and the validations of a caller's arguments in `ComponentRenderArguments`, so `BaseComponent` stays about rendering.
- **The template is a function of the render arguments.** It renders in the same pass as the element, so a whole tree shows at once and without Stimulus, and it reads what declarations read. The live component keeps the behaviour (actions, callbacks), never the rendering.
- **One writer per element.** A component's element is written only by its directive: the parent's re-renders and the component's own changes go through it, so they never undo each other.
- **No wrapper element.** The component lives on the element `render()` returns, so the DOM, the CSS and the accessibility tree have no extra boxes.
- **No custom elements.** Stimulus controllers on plain elements, rendered with lit-html (design principle P7).
- **Stimulus actions instead of event listeners.** Behaviour is wired in `data-action`, where it can be read, combined and validated; nothing is added in `connect()` that has to be removed in `disconnect()`.
- **Explicit class overrides.** A caller's classes are merged last and can switch a class off; adding `tw:p-4` does not remove `tw:p-2`.
- **Props untyped.** Values are typed because Stimulus writes them into the DOM; props stay in JS, so only their names are validated.
- **Everything that can be inferred is.** The identifier, `data-component`, `data-controller`, value attributes and action descriptors are written by the framework from the declarations.
