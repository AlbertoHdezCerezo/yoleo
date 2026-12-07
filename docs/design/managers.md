# Managers

How a page asks the background to do something: the `BaseManager` base class, the declarations a manager uses to say what triggers it and what it may reply, how pages trigger it and how the background runs it, and the `Initializer` that connects every manager to the event router. Ticket: [#157](https://github.com/AlbertoHdezCerezo/yoleo/issues/157).

## A manager is one endpoint

A manager is **one thing YoLeo can be asked to do**: start a download, disconnect the account. It is written Rails-style, like a controller action ([technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) › C4 model, consolidated for level 4 › "Level 4 · managers and models, Rails-style"):

- its `static {}` block declares the event that triggers it, the events it may reply with, and which exception gives which reply, so the whole contract reads in one place;
- its `run(event)` is thin: the **models** do the work, and **libraries** hold the technical logic (the pipeline, the reMarkable cloud, storage);
- a manager exists only where the UI needs one.

Triggers and replies are ordinary events ([events.md](events.md)): a reply is an event whose `replyTo` is the trigger's `eventId`. They are declared `BaseEvent` classes written with the managers that use them, in `src/app/events/<area>/`; the managers live in `src/app/managers/<area>/`.

```
src/lib/managers/
  index.js                           re-exports BaseManager, Initializer and ManagerError
  base_manager.js                    BaseManager: trigger, handle, run, reply, publish
  definition.js                      ManagerDefinition: the trigger, the replies, the rescues
  mixins/manager_definition_dsl.js   ManagerDefinitionDsl: triggeredBy, repliesWith, rescues
  initializer.js                     Initializer: start
  errors.js                          ManagerError
src/app/managers/<area>/<name>_manager.js
src/app/events/<area>/<name>.js
```

### Revised on 5 Dec 2026

The design's first draft gave every manager a `dependsOn`, reactions to other managers' events and a start-up hook, and the initialiser ordered start-up from the dependencies ("Level 4 · initialiser"). Alberto revised it on 5 Dec 2026: a manager is one endpoint and nothing else.

- **No `dependsOn`**: a manager depends on nothing but its models, so there is no start-up order to work out.
- **Reactions belong to models**: what must happen when something changes is the model's logic, not a manager listening to another.
- **Start-up work belongs to background services** (the worker, recovery), started by the background entry point ([background.md](background.md)), not by managers.

## A manager, start to finish

```js
// src/app/events/downloads/start_download.js, download_started.js, no_account.js
class StartDownload extends BaseEvent { static { this.named('downloads.start'); this.field('link', String, { required: true }); this.field('name', String) } }
class DownloadStarted extends BaseEvent { static { this.named('downloads.started'); this.field('download', Object, { required: true }) } }
class NoAccount extends BaseEvent { static { this.named('downloads.noAccount') } }

// src/app/managers/downloads/start_manager.js
export class StartManager extends BaseManager {
  static {
    this.triggeredBy(StartDownload)
    this.repliesWith(DownloadStarted, NoAccount)
    this.rescues(NoAccountError, NoAccount)
  }

  async run (event) {                  // event: a StartDownload, validated; event.sender, event.eventId
    const download = await Download.start({ link: event.link, name: event.name })
    return this.reply(DownloadStarted, { download: download.toObject() })
  }
}

// a page
const reply = await StartManager.trigger(context, { link })
reply instanceof DownloadStarted     // or NoAccount, EventRejected, EventFailed

// the background script, at its top level
new Initializer({ managers: Managers, router, broadcaster, logger }).start()
```

## The declarations

In the manager's `static {}` block, built like every declared class in YoLeo on the declarations library ([declarations.md](declarations.md)): `ManagerDefinitionDsl`, which `BaseManager` extends itself with, writes into the class's `ManagerDefinition`.

| Declaration | What it does |
|---|---|
| `this.triggeredBy(Event)` | The event class that triggers it. Required; one per manager (declaring it again replaces it), and no two managers share one. |
| `this.repliesWith(...Events)` | The event classes it may reply with. `EventRejected` and `EventFailed` come with every manager. |
| `this.rescues(ErrorClass, Event, fields = (error) => ({}))` | When `run` throws an `ErrorClass` (or a subclass of it, as Rails' `rescue_from`), reply with `Event`, its fields built from the exception. Tried in declaration order: the first that matches wins. |

**Inheritance.** Each class's definition (`Manager.definition`) starts as a copy of its parent's, so a subclass adds replies and rescues without changing its parent.

**The definition is validated once,** the first time the manager is used (`trigger`, a new instance, or the initialiser). A wrong declaration raises the declarations library's `DeclarationError`, whose `owner` names the manager:

- no `triggeredBy`;
- a trigger, a reply or a rescue's reply that is not a `BaseEvent` class;
- a `rescues` whose reply the manager does not `repliesWith` (`EventRejected` and `EventFailed` need no declaring).

It also validates the definition of every event it names, so an event with wrong declarations raises its own `DeclarationError` when the background starts.

## Triggering, on a page

`Manager.trigger(context, fields)` builds the trigger with the page as its `sender` and sends it with `context.send(event, replies)`, `replies` being the events the manager declares. `context` is the page's application context, which holds its `MessageClient` (`send`) and knows which page it is (`sender`); until the application context exists, a `MessageClient` is one. It resolves with the reply as an instance of its class, and never rejects ([PE-1](../requirements/non-functional-requirements.md#pe-1)):

| What happens | The reply |
|---|---|
| The fields do not validate | An `EventRejected` with their `validationErrors`, at once; nothing is sent. |
| The manager replies | One of the events it declares, `EventRejected` or `EventFailed`. |
| No reply comes | An `EventFailed`, `reason: 'NO_REPLY'` (see [messaging.md](messaging.md#an-event-and-its-reply)). |

A field the trigger does not declare is a bug in the page: it raises the events library's `ArgumentError`.

## Running, in the background

The initialiser gives each trigger to `handle(message, { sender })` of a **fresh instance** of its manager, built with `{ broadcaster, logger }`. One instance handles one trigger, as a Rails controller handles one request: `reply` knows which trigger it replies to, and two triggers handled at once never mix their replies. State that must last lives in the models' storage, never in the manager (code-quality §6).

1. `handle` builds the trigger with `Trigger.fromMessage(message, sender)`. If it does not validate, it replies `EventRejected` with its errors, logged at info level, and does not run.
2. It calls `run(event)`. `run` returns `this.reply(Event, fields)`, which builds the reply with `replyTo` set to the trigger's `eventId` and `'background'` as its sender. Replying with an event the manager does not declare raises a `ManagerError`: a bug, handled as in 3.
3. An exception a `rescues` matches gives its reply, logged at info level. Any other gives an `EventFailed` with `reason: 'INTERNAL'`, logged as an error with the exception's name and stack.
4. The reply is validated before it is returned; one that does not validate is a bug: an `EventFailed` (`'INTERNAL'`), logged as an error.

So every trigger gets a reply, and every failure the UI can explain has a reply of its own for a plain message ([SH-1](../requirements/functional-requirements.md#sh-1)). A message carrying a field the trigger does not declare makes `handle` raise an `ArgumentError`, which the event router replies to with an `EventFailed`.

`publish(event)` sends an event to every open page through `EventBroadcaster#publish` ([messaging.md](messaging.md#broadcasts)), for a manager whose work changes what other pages show.

### Never logged

Logs name the manager and the events by their `toString()` (name, ids, sender), and an exception by its name and its stack without its message, which may quote a payload value. A payload value is never logged ([SE-5](../requirements/non-functional-requirements.md#se-5)).

## Finding and starting the managers

Managers are found like the components: `scripts/registries.js` writes `src/app/managers/index.js`, one namespace per area folder, from the files ending in `_manager.js`. `downloads/start_manager.js`, which exports `StartManager`, is `Managers.Downloads.Start`. Adding a manager is adding its file.

`new Initializer({ managers, router, broadcaster, logger }).start()`, called synchronously at the top level of the background script, by `startBackground` ([background.md](background.md)):

1. validates every manager's definition; two managers triggered by the same event raise a `DeclarationError` naming both;
2. registers each one with the router, `router.handle(trigger's name, (message, context) => new Manager({ broadcaster, logger }).handle(message, context))`;
3. calls `router.listen()`, so the message that woke the background is not lost (code-quality §6).

Nothing is registered unless every manager is valid.

## Nothing at load time

Pages import a manager class only for `trigger`. Importing a manager, or the models it uses, does nothing at load time: no database opened, no listener registered, nothing started. The `code-reviewer` checks it, and the popup's bundle size is looked at once the first managers exist.

## Errors

| Error | When |
|---|---|
| `DeclarationError` (declarations library) | A manager's definition is wrong, or two managers share a trigger. |
| `ManagerError` | A manager replies with an event it does not declare, or does not define `run`. Replied to with an `EventFailed`. |

## The Configurations managers

The first real managers, behind the Configurations view ([UC36](../requirements/use-cases.md#uc36)–[UC40](../requirements/use-cases.md#uc40)); ticket [#309](https://github.com/AlbertoHdezCerezo/yoleo/issues/309). They show the pattern every area follows: the events in `src/app/events/<area>/`, the managers in `src/app/managers/<area>/`, and the model doing the work, so each `run` only finds, changes and saves a `DownloadConfiguration` ([models.md](models.md#downloadconfiguration)).

```
src/app/events/configurations/    ListConfigurations, ConfigurationsListed, SaveConfiguration, ConfigurationSaved,
                                  ConfigurationRefused, DeleteConfigurations, ConfigurationsDeleted
src/app/managers/configurations/  list_manager.js, save_manager.js, delete_manager.js
```

| Manager | Trigger | Replies |
|---|---|---|
| `Configurations.List` | `ListConfigurations` (`configurations.list`) | `ConfigurationsListed { configurations }`: the default first, created if needed ([CO-1](../requirements/functional-requirements.md#co-1)), then the websites' by name, each as its `toObject()` with its `id`. |
| `Configurations.Save` | `SaveConfiguration { configuration }` (`configurations.save`) | `ConfigurationSaved { configuration }`, or `ConfigurationRefused { validationErrors }` with nothing saved. |
| `Configurations.Delete` | `DeleteConfigurations { ids }` (`configurations.delete`), at least one id | `ConfigurationsDeleted { succeeded, failed }`. |

- **Saving.** Without an `id`, `configuration` is a new configuration, built as sent; the model refuses a second default (`isTheOnlyDefault`). With one, the stored configuration is found and only its `site`, `folderPath`, `sizeLimit` and `acceptedFormats` change: its `kind` never does.
- **Validation errors are a refusal reply,** not an `EventRejected`: the trigger was valid, the configuration it carries is not. `ConfigurationRefused`'s `validationErrors` are the model's `errors` as their `toObject()`, `{ owner, field, rule }`, so they cross the browser as plain data. A website that has a configuration already breaks `siteIsUnique` on `site`, so the view can offer to edit it (UC37). An `id` with no configuration, a `RecordNotFoundError` the manager `rescues`, breaks `exists` on `id`: the view's list was out of date.
- **A batch replies `{ succeeded, failed }`,** the shape every batch in the catalogue gives ([#281](https://github.com/AlbertoHdezCerezo/yoleo/issues/281)): `succeeded` the ids done, `failed` one `{ id, reason }` for each other one. `Configurations.Delete` deletes each id in turn and never stops at a failure ([SH-5](../requirements/functional-requirements.md#sh-5)); its reasons are `'DEFAULT'` (the default is never deleted) and `'NOT_FOUND'`, exported with `ConfigurationsDeleted`.

No other page is told that a configuration changed: no broadcast until a view needs one. Website names and folder paths are the user's: they are in the payloads, never in a log line or an error message ([SE-5](../requirements/non-functional-requirements.md#se-5)).

## Not yet

The managers and events of each area; background services (the worker, [#205](https://github.com/AlbertoHdezCerezo/yoleo/issues/205); recovery, [#206](https://github.com/AlbertoHdezCerezo/yoleo/issues/206)) and their start-up in the background entry point ([background.md](background.md)); the page's application context; the restricted list of what page scripts may trigger, with the widget.
