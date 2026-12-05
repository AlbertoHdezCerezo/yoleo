# The vault (storage library)

`src/lib/storage/` is where YoLeo keeps everything that must outlive the background: the account, the downloads and their attempts, the configuration. The background can be stopped at any moment and the browser can restart, so nothing that matters lives only in memory ([DA-4](../requirements/functional-requirements.md#da-4)), and the history has no limit ([HI-1](../requirements/functional-requirements.md#hi-1)). It implements the "Storage" library of the [technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) (C4 model, consolidated for level 4 › Level 3 · Background › Libraries), introduced by [#121](https://github.com/AlbertoHdezCerezo/yoleo/issues/121).

```
src/lib/storage/
  database.js   Database: open, store(name)
  store.js      Store: find, all, put, update, delete
  errors.js     StorageError, RecordNotFoundError, StorageFullError
```

Nothing above the vault touches IndexedDB. The models (#144) read and write through a `Store`.

## Where the data lives

One IndexedDB database, `yoleo`, in the extension's origin. The browser removes it with the extension, and nothing goes to `storage.local` or `storage.sync`.

```js
const database = await Database.open({ version: 1, stores: ['accounts', 'downloads'] })
const downloads = database.store('downloads')

await downloads.put({ id: 'd1', link: 'https://example.com/a.pdf', status: 'queued' })
await downloads.update('d1', (download) => ({ ...download, status: 'running' }))
```

`Database.open` takes the version and the names of every store the app uses. When the version is higher than the one on disk, the upgrade creates each declared store that is missing, keyed by the record's `id`. An upgrade never deletes a store: removing or reshaping data is a migration, written with the ticket that needs one. Asking for a store that was not declared is a bug, and throws `StorageError`.

An upgrade waits for every other connection to the database to close. When another page holds an older version open, the browser blocks the upgrade and `Database.open` rejects with `StorageError` instead of waiting; the upgrade is then dropped, so a rejected open changes nothing.

## Store rules

- **Plain records.** A record is a plain object the browser can clone: no class instances, no functions; a `Blob` is fine. The models turn records into instances and back.
- **Ids.** Every record has a non-empty `id`, made by the caller (the models use `crypto.randomUUID()`). `put` without one rejects with `StorageError`.
- **One transaction per call.** Each method is one transaction, and a write resolves only once it has committed.
- **One transaction per update.** `update(id, change)` reads the record, calls `change` and writes the result in the same transaction. IndexedDB runs write transactions on the same store one after another, so two updates of the same record never lose each other's change. `change` must be synchronous (a transaction closes at the first `await`) and keep the id; a changed id rejects with `StorageError` and writes nothing. A missing record rejects with `RecordNotFoundError`.
- **Errors.** A failed read or write rejects with `StorageError`, which names the store, the operation and the id, never the record's contents: links and names are the user's (SE-5). The browser's own message is dropped because it can quote the record; only its kind is kept. A full disk (`QuotaExceededError`) becomes `StorageFullError`, so the app can tell the user YoLeo has no room left.

## No indexes yet

`all()` returns every record in id order, and filtering is the models' job (`search`). An index is added, with a version bump, when a list is too slow without one (PE-7 is a later ticket). Until then each store has only its key.

## Encryption

Encryption is deferred: records are stored as they are. `Store` is the one place where records are read and written, so encryption goes there later, encrypting each record on `put` and decrypting it on `find` and `all`, without touching the models. Web Crypto calls cannot run inside an IndexedDB transaction, so `update` will then need its own lock per record instead of a single transaction.

## Not yet

Encryption, migrations of existing records, indexes, emptying a store ("delete everything") and deleting the database each come with the ticket that needs them.
