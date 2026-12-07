# The background

The background is YoLeo's long-running side: a service worker in Chrome, a non-persistent background script in Firefox (still MV2 until its own milestone ticket). Nothing a page asks for happens until it runs. This document covers its entry point: what it starts and in which order. It follows the [technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc), C4 model, consolidated for level 4: Level 2 · Containers (the background) and Level 4 · initialiser. Ticket: [#306](https://github.com/AlbertoHdezCerezo/yoleo/issues/306).

```
src/background/
  scripts.js             the entry point: one call, with the real browser and managers
  start_background.js    startBackground: logger, database, router, broadcaster, Initializer
  database_schema.js     DATABASE_VERSION and DATABASE_STORES
```

## The entry point

The manifest names `background/scripts.js` for both browsers: `"chromium:service_worker"` and `"firefox:scripts"` with `"firefox:persistent": false`. Extension.js bundles it into one file, `background/service_worker.js` in the Chrome build and `background/scripts.js` in the Firefox one. The file is one call:

```js
startBackground({ browser: extensionApi(), managers: Managers })
```

`Managers` is the registry `scripts/registries.js` writes ([managers.md](managers.md#finding-and-starting-the-managers)). `extensionApi()` gives the extension APIs of the browser the build is for: `chrome` in the Chrome build, `browser` in the Firefox one ([browser.md](browser.md)). `startBackground` takes them as an argument, so the specs give a fake browser instead.

## What it starts, in order

`startBackground` is synchronous, and awaits nothing:

1. a `Logger`, on a `MemoryLogStore` for now, as nothing reads the background's logs yet (where they are kept is decided with the logs view). Its context names the background only, `{ context: 'background' }` ([SE-5](../requirements/non-functional-requirements.md#se-5));
2. the database: `Database.open(…)` starts opening it, and the promise goes to `BaseModel.useDatabase`;
3. the `EventRouter` and the `EventBroadcaster`, on the browser's `runtime`;
4. `new Initializer({ managers, router, broadcaster, logger }).start()`, which registers every manager and makes the router listen.

The browser stops the background after 30 seconds idle, and wakes it for a message only if its listener was added synchronously, at the top level (code-quality §6). So the router listens before anything is awaited, the opening of the database included, and every trigger gets a reply, an `EventFailed` at worst, never silence ([PE-1](../requirements/non-functional-requirements.md#pe-1)).

## A database that is still opening

`Database.open` is asynchronous, and the router must listen before it resolves. `BaseModel.useDatabase` takes a promise of the database as well as the database: every model operation is already asynchronous, so the model store awaits it before touching a store. A trigger that arrives while the database opens waits for it, then runs.

If the opening fails (a `StorageError`: the browser refused it, or a newer version is on disk), the background logs the error's name, and every model operation rejects with that error. The manager then replies `EventFailed`, as for any unexpected error. Nothing is retried here: the next start of the background opens it again.

## The stores

`DATABASE_STORES` lists every store an app model declares with `storedIn` (`accounts`, `downloadConfigurations`, `jobs`), and `DATABASE_VERSION` is 1. A spec reads each model in `src/app/models/` and fails when its store is missing from the list, so a new model cannot forget it. Adding a store raises the version by one: `Database.open` creates the missing stores on upgrade ([storage.md](storage.md#where-the-data-lives)).

## Still to come

- **The worker, its lanes and the transfer host** ([#205](https://github.com/AlbertoHdezCerezo/yoleo/issues/205)): `startBackground` builds them, after the managers are registered.
- **Recovery** ([#206](https://github.com/AlbertoHdezCerezo/yoleo/issues/206)): at start, jobs the background was running when it stopped are taken up again.
- **A persistent log store**, with the logs view.
