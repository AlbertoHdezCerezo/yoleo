---
name: code-quality
description: YoLeo's code-quality checklist for JavaScript (ESM, StandardJS, Jest), Stimulus and lit-html components, Tailwind 4, the browser extension, accessibility and secrets. Use while planning or writing code, and when reviewing a change; the `code-reviewer` agent applies it to every pull request.
---

# Code quality

The conventions every YoLeo change follows. Apply them while writing code, not only at review. When a file you touch breaks one of them, fix it in the same PR rather than copying the pattern.

Each rule names the label the `code-reviewer` agent gives a breach: 🔴 blocking, 🟡 suggestion, 🔵 question, ⚪ nit.

## 1. Checks pass

- `npm run lint` (StandardJS) and `npm test` pass. 🔴 StandardJS skips dot-directories, so code in one (`.storybook/`) is linted by naming it in the `lint` script. 🟡
- Components, stories, styles or the theme changed: `npm run test:accessibility` passes. 🔴
- Manifest or build config changed: `npm run build` passes, and `npm run build:firefox` when the change is browser-specific. 🔴
- No `// eslint-disable` or `/* global */` without a one-line reason. 🟡

## 2. Tests

- Every new module under `src/` with behaviour of its own has a test at the mirrored path under `test/` (`src/lib/ui_framework/html/html_tag.js` → `test/lib/ui_framework/html/html_tag.test.js`). New behaviour in an existing module gets tests in its existing file. 🔴 Does not apply to an `index.js` that only re-exports, or to a base class whose behaviour its subclasses' tests cover.
- Specs are grouped by public interface: `describe('<ClassName>')`, then one `describe` per `constructor`, `#method`, `#getter`, `.staticMember`, and one per exported function. Validation rules and their errors go under `constructor`. 🟡
- A test must be able to fail: it asserts on output, not on the mock it set up, and would go red if the code under test were removed. Mocks stop at the boundary (browser APIs, `fetch`, the reMarkable cloud), never the module under test. 🔴
- Specs never assert literal text written for people: not an error's message, nor a log line's content (no exact strings, no regular expressions over them). Rewording one would break the spec for nothing, and text with durations or counts in it makes it flaky. Assert the error's kind and its fields (`reason`, `code`), a log's level and context, and, for SE-5, that a secret or a name is absent. Does not apply to text that is the output itself (rendered markup, a GraphQL query, a file name). 🟡
- Tests that need the DOM declare it with a `/** @jest-environment jsdom */` docblock; the default environment is `node`. ⚪
- Tests never reach the network. Tests against the real reMarkable cloud use the test account only and run on demand, never in `npm test`. 🔴
- Test script names follow `test:<what it checks>`: `test:components`, `test:integration`, `test:accessibility`. 🟡

## 3. JavaScript

- ESM only: `import`/`export`, no `require` or `module.exports`. Relative imports include the `.js` extension (`'./errors.js'`). 🔴
- Implement only what is used: every exported function, class, method, getter, option and constant has a caller elsewhere in the code, or is named by the ticket the PR implements. Tests and JSDoc examples don't count as callers. Nothing goes in for a later ticket ("HtmlTag will need it"); the PR that needs it adds it. 🟡
- Don't check argument types or shapes: no `instanceof`, `Array.isArray` or `typeof` guards on what a caller passes, and no tests for them. A caller that passes the wrong thing makes the code fail on its own. Validate only the domain rules a ticket asks for (valid HTML or ARIA attribute names and values, Stimulus identifiers, …), raising the module's error class. 🟡
- Prefer array and iterator methods (`map`, `flatMap`, `filter`, `reduce`, `forEach`, `Object.entries(…).map(…)`) over `for` and `while` loops, in code and in tests. 🟡
- Model the logic with classes that have clear interfaces, not ad-hoc bags of values. No getter or helper that returns a plain object for others to unpack or pass on (a `#folderDependencies` getter returning `{ fileSystem, graphqlClient, logger }`, a `…Dependencies` typedef to match). Build the instance directly instead (a private factory method such as `#folderFrom(node)`), or name the concept as a class with its own methods. A class holds only what it uses: one that receives a dependency only to hand it on is the same smell. Does not apply to named constructor and method arguments (`new Folder({ id, name })`, `send({ label, url })`), the codebase's way of passing parameters, nor to test helpers. 🟡
- A class configured in a `static {}` block (a model, a stage, a component, a GraphQL node or operation, a format parser, an event) gets its DSL from the declarations library, as `docs/design/declarations.md` describes: a `<Thing>DefinitionDsl` mixin in the `mixins/` folder next to its definition, built with `definitionDsl`, which the base class `Base<Thing>` extends itself with (`static { extend(this, <Thing>DefinitionDsl) }`); a `<Thing>Definition` in that folder's `definition.js`, with `copy(owner)`, extending `BaseDefinition` when its declarations are checked, its checks in `validateDeclarations()` and raised with `raiseDslDeclarationErrorWith`. A library gets only the declarations it uses. Typed fields are the library's `FieldDeclaration`s, whose rules (`required`, `type`, `in`) come from the validations library (`src/lib/validations/`); validations of a class's own are declared with `ValidationsDsl`, kept in a `Validations`, and each reports into the `ValidationErrors` it is given (`errors.add(field, rule)`); a broken rule is the shared `ValidationError { field, rule }`. No hand-written `definition` getter or `WeakMap` of definitions, no `DeclarationError`, `ValidationError`, field class, rule class or `propertyDescriptorOf` of a library's own. 🟡
- Public functions, classes and methods carry JSDoc types (`@param`, `@returns`, `@typedef` for data shapes). 🟡
- `const` by default, `let` only when reassigned. Don't mutate arguments; return a new value. 🟡
- `async`/`await` over `.then()` chains. Every promise is awaited, returned or explicitly handled; a floating promise in an event handler or listener swallows its error. 🔴
- Errors: throw an `Error` subclass (`src/lib/**/errors.js`) with a message that names the thing and the bad value, but never a token, pairing code or key (§8). No empty `catch {}`; a `catch` that recovers says why in one line, unless the `try` only tests the input (`try { JSON.parse(text) } catch { return false }`). 🟡 (🔴 when it hides a failed download from the user)
- No magic values: a number or string with a meaning gets a named constant next to its use. ⚪
- Names say what a thing is in the domain's words (see the glossary in `docs/requirements/`). To the user it is always a **download**, never an "upload". 🟡 in code, 🔴 in text the user sees

## 4. Components (Stimulus + lit-html)

The component model is described in `docs/design/components.md`, written by #31; component discovery and naming come from #32. That document wins over this list.

- A component is a Stimulus controller that extends `BaseComponent` from `src/lib/ui_framework`, at `src/lib/ui_framework/components/<name>_component.js` (a base component, namespace `Ui`) or `src/app/components/<namespace>/<name>_component.js`. Its identifier comes from the path (`yo-ui--<name>`, `yo-<namespace>--<name>`) and is never written by hand. 🔴
- An application component's namespace is `layout`, the area or flow it belongs to as the user sees it (`new_download`, `downloads`, `documents`, `notices`, `configurations`, `profile`, `pairing`), or, for a surface's layout and sections only, `surfaces/<surface>` (see "Folders" in `docs/design/components.md`). 🟡
- Everything the framework can infer is not declared: values, actions, targets and params go through the DSL and the template's tools (`this.htmlTag()`, `this.stimulus.*`, `this.boundMethodToChildComponent()`), not hand-written `data-*` strings. 🟡
- What goes inside the element is a `static template()`, a function of the component's values, props and slots: `this` there is the render arguments (`this.open`, `this.slots.x`, `this.id`), never the live component. No `this.element`, targets or inline `@event` listeners in a template. 🟡
- State a template shows is a value (or a prop the parent passes), never a plain field: changing a field renders nothing. 🔴
- A rule that ties several arguments together is a named validation (`this.validates('linkMustHaveAnHref')` and its static method), not a check inside the template. 🟡
- A list of components is rendered with `repeat()` and a key, so each element and its state follow their item. 🟡
- Behaviour uses Stimulus actions, targets and values, not `addEventListener` and `querySelector`. 🟡
- Anything a component adds in `connect()` (a listener on `window`, a timer, an observer) is removed in `disconnect()`. 🔴
- Anything shown inside a component is a slot, typed to its component; repeated structured parts are a small child component. 🟡
- Build from the components that exist, the base components (`src/lib/ui_framework/components/`) first ("Build from the components that exist" in `docs/design/components.md`). A template never hand-builds what a component already draws (anything in that section's table: a button, a link, an icon, a heading or styled text, a count, a label, a state, an avatar, a tooltip, a spinner, an empty state or a message), nor styles text a `label`, `legend` or heading holds instead of placing a Text in it: it renders that component and adapts it with slots, variants, a `classes` object that switches off its own classes, and ARIA. A component outside Button's family never puts another component's class constants (`BUTTON_CLASSES`, `BUTTON_VARIANTS`) on an element of its own; naming one in a caller's `classes` to switch it off is adapting. A look the component lacks is added to it as a variant or size, not drawn beside it. 🔴 Widgets with a role of their own (tab, menu or tree item, segmented option, nav item, a field's trigger, a row's stretched title) keep their own element; one that isn't clearly such a widget is a 🔵 asking why no component fits.
- Every option that changes the look is a variant writing `data-<name>`; a look that depends on a second option is written behind that option's data attribute, not in a loop or a conditional class. 🟡
- Rendering goes through lit-html bindings. Never `unsafeHTML`, `innerHTML` or string-built markup with data that came from a page, a document title or the cloud. 🔴 `unsafeStatic` on a tag name the code has already checked against a fixed list is fine.
- A component that is rendered gets a story next to it (`<name>.stories.js`) covering its variants and states, so they can be tried in the browser without the extension. A component state the change adds or alters with no story: 🟡 (🔴 when the ticket's Done when names it). Pages that are not components, such as the popup's `index.html`, are checked in the built extension.
- Stories follow "Stories" in `docs/design/components.md`:
  - `layout: 'fullscreen'`;
  - **Overview** first, then a **Playground** built with `playground()`, with a control for every variant and value (and the tag, when more than one is allowed);
  - one story per group of variants or states, built from `showcase()` sections that each have a heading and a sentence of description;
  - every example labelled, and light and dark side by side where colour matters.

  A component with no Playground, or a story with no headings or unlabelled examples: 🟡.

## 5. Tailwind 4

- Every utility class carries the `tw:` prefix. 🔴
- Use the semantic tokens from `src/app/styles/theme.css` (`tw:bg-page`, `tw:text-ink`, `tw:shadow-hard`), not raw palette steps, hex values or arbitrary values (`tw:bg-[#fafaf8]`). 🟡
- Class names are complete literal strings. A class built by concatenation (`` `tw:bg-${tone}` ``) is invisible to Tailwind's scanner and silently missing from the build. 🔴
- Two classes for the same property never apply together: write their conditions so they exclude each other. 🟡

## 6. Browser extension

- The background context (service worker on Chromium, event page on Firefox) can be stopped at any moment. State that must survive lives in the extension's storage API, not in module variables; a long `await` chain in the background is a 🔵 asking what happens if it is stopped halfway.
- Event listeners in the background are registered synchronously at the top level, not inside an `await` or a callback, or the browser does not wake the worker for them. 🔴
- No remote code: no `eval`, `new Function`, inline scripts or scripts loaded from a URL. 🔴
- A new entry in `permissions` or `host_permissions` names its use case or requirement in the PR. Without that, 🔵; when narrower access would do (`activeTab` instead of `<all_urls>`), 🟡.
- Messages crossing contexts are validated by the receiver: check `sender` and the message shape before acting. Content scripts and web pages are untrusted. 🔴
- Code runs on both Chromium and Firefox. Browser-specific branches are compared side by side (the reviewer's "mirrored code" check). 🟡

## 7. Accessibility

- Interactive elements are native (`button`, `a`, `input`, `select`); a custom one has a role, a keyboard path and a visible focus style. 🔴
- Every form control has a label; icon-only buttons have an accessible name. 🔴
- Dialogs and menus move focus in and give it back on close; `Escape` closes them. 🔴
- Changes the user did not trigger directly (a toast, download progress, an error) are announced (`role="status"`, `aria-live`). 🟡
- State is never shown by colour alone; motion respects `prefers-reduced-motion`. 🟡
- ARIA only where native semantics are not enough, and only through `this.aria({...})` in components. 🟡

## 8. Secrets (SE-5)

- Tokens, pairing codes and keys are never logged, shown in the UI, put in an error message, a URL, a story, a fixture or a commit. Look at every logger call, `console.*`, thrown message and test fixture in the diff. 🔴
- Test data uses obvious fakes (`'pairing-code-fixture'`), never a real value. 🔴
- Encryption is deferred: no YoLeo password or lock, and nothing that claims to cover SE-1 – SE-3, PA-8, PA-9 or UC57. 🔵

## 9. Project rules

- A new dependency in `package.json` is approved by Alberto in the ticket or PR. 🔴 when it is not.
- `docs/requirements/` is generated; a hand edit to it is 🔴.
- Commits, branch and PR follow `git-workflow`: Conventional Commits with the issue number when there is one, one topic, and no assistant name, tag, `Co-Authored-By` or "Generated with" line anywhere. 🔴 for attribution, 🟡 otherwise.
- Comments explain why, in one or two lines; the story of how it was found goes in the commit message. 🟡
