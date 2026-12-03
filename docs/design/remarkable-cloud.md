# The reMarkable cloud library

`src/lib/remarkable_cloud/` is how YoLeo reaches a reMarkable library: it finds folders, downloads documents into them, and renames, moves, trashes and deletes them. This document is the library's own design; it supersedes the "Cloud library: lib/remarkable" draft of the [technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) for this library.

How the cloud itself works (hosts, sign-in, requests, the sync protocol, what was observed and how) is in [`PROTOCOL.md`](../../src/lib/remarkable_cloud/PROTOCOL.md).

## Namespaces

YoLeo reaches a library in two ways ([#33](https://github.com/AlbertoHdezCerezo/yoleo/issues/33)): the reMarkable web app's API now, and the sync protocol later, as a fallback, because reMarkable can lock the private web API with one deploy. Each way is a **namespace**: a class with the same abstract classes and the same errors as static fields.

```
src/lib/remarkable_cloud/
  base_api/      BaseApi       the abstract classes and errors
  web_api/       WebApi        the web app's API
  events_api/    EventsApi     live changes, WebApi only
  internal_api/  InternalApi   the sync protocol (fallback)
```

`BaseApi` declares what every API does; each API extends it in its own folder:

```js
// web_api/document.js
export class Document extends BaseApi.Document {
  static name = 'WebApi.Document'
  async rename (name) { … }                 // the web app's RenameFile
}

// web_api/web_api.js
export class WebApi extends BaseApi {
  static Document = Document
  static NetworkError = NetworkError        // web_api/errors.js: extends BaseApi.NetworkError
  static async connect ({ logger, options }) { … }   // returns a WebApi.Account
}
```

A folder for what the APIs share without it being part of the interface (`common/`) is added only when something needs it.

### The abstract classes

Each holds an item's data and declares its actions. Every action throws until an API implements it:

```
BaseApi.NotImplementedError: WebApi.Document does not implement rename()
```

| Class | Data | Methods |
|---|---|---|
| `Account` | `fileSystem` | `checkConnectivity()` |
| `FileSystem` | | `topLevelFolder`, `listFolders()`, `findFolderByPath(path)`, `findDocumentById(id)` |
| `Folder` | `id`, `name`, `parentId` | `createFolder(name)`, `upload(file, options)` |
| `Document` | `id`, `name`, `folderId` (null at the top level and in the trash), `inTrash` | `rename(name)`, `moveTo(folder)`, `trash()`, `delete()` |

The constructors check the domain rules only (an id and a name are not empty), never argument types; a broken rule is a `BaseApi.ArgumentError`. `topLevelFolder` is a getter, and an API overrides it as one. An API may move logic shared by every API into a base class (like `findFolderByPath` on top of `listFolders`).

### Rules

- **Callers only use what `BaseApi` declares.** The managers and the transfer host never call a method only one API has, so the API underneath can change without them changing:
  ```js
  const account = await WebApi.connect({ logger })
  const folder = await account.fileSystem.findFolderByPath('/Books')
  const document = await folder.upload(file, { name: 'Dune', onProgress })
  await document.rename('Dune (2021)')
  ```
- **Sync state is private to each API.** Whatever an API keeps to know what changed or when a write is safe (the generation the sync protocol compares before writing, a cursor) never appears in `BaseApi`'s signatures: callers never hold or pass it.
- **Connecting is not part of the interface**, because each API connects differently: `WebApi.connect` uses the browser's web login, `InternalApi.pair` will use a pairing code. Live changes are not part of it either: `EventsApi` only exists next to `WebApi`.
- **Each API throws only its own errors**, one per kind of `BaseApi`, plus the shared `ArgumentError` and `NotImplementedError` (see below).
- **Every class and error of a namespace is named `<Namespace>.<Class>` explicitly**, so the name survives minified builds: `static name = 'WebApi.Document'` on a class, `NetworkError.prototype.name = 'WebApi.NetworkError'` on an error.
- **Each API is proven by the contract suite**, `behavesLikeAnApi(namespace)` in `test/support/remarkable_cloud/`: it checks that every class of the namespace extends the matching `BaseApi` class and overrides every abstract member it declares, and that the namespace has its own error of every kind but the shared ones, all named after the namespace. Each later ticket adds its scenarios to it (download a PDF and find it in its folder, rename it, …), so `InternalApi` will be proven against exactly the same behaviour as `WebApi`.

## Errors

`BaseApi` defines the kinds of failure, in `base_api/errors.js`, all extending `BaseApi.CloudError`. Each API defines its own error of every kind but the shared ones, extending the base one, so a caller chooses how specific to be:

```js
catch (error) {
  if (error instanceof BaseApi.AccessLostError) askToConnectAgain()   // from any API
  if (error instanceof WebApi.ProtocolError) …                          // only from the web app's API
}
error.name        // 'WebApi.ProtocolError': in every log line and error report
error.retryable   // from the kind: the same for every API
error.cause       // the original error, when there is one
```

`retryable` is what [R3](../requirements/use-cases.md#r3) uses to decide what is tried again.

| Kind | When | `retryable` | User sees |
|---|---|---|---|
| `NetworkError` | no network, a timeout, a 5xx | yes | [F1](../requirements/use-cases.md#f1): try again later |
| `AccessLostError` | YoLeo cannot reach the account any more: the web login ran out and cannot be renewed, or (later) the pairing was withdrawn; `reason` says which | no | [F3](../requirements/use-cases.md#f3): connect again ([PA-5](../requirements/functional-requirements.md#pa-5)) |
| `ProtocolError` | an answer YoLeo does not understand ([SH-8](../requirements/functional-requirements.md#sh-8)) | no | [F4](../requirements/use-cases.md#f4): YoLeo's own error, with the support link |
| `CloudRejectedError` | the cloud refused a request and said why | no | the reason |
| `FileTooLargeError` | the file is over the cloud's limit ([DL-18](../requirements/functional-requirements.md#dl-18)) | no | the limit |
| `DocumentGoneError` | the document is no longer in the cloud ([DM-10](../requirements/functional-requirements.md#dm-10)) | no | marked as gone |
| `ArgumentError` | YoLeo called the library wrongly; shared by every API, so it has no per-API version (the base classes' own checks throw it) | no | (a bug) |
| `NotImplementedError` | an API does not implement a member of `BaseApi`; thrown by `BaseApi` itself, so it has no per-API version | no | (a bug) |

- `CloudError` is only the parent of every kind: an API has no `CloudError` of its own, because its errors extend the base kinds, not it. So `WebApi.CloudError` (like `WebApi.ArgumentError` and `WebApi.NotImplementedError`) is inherited from `BaseApi` and matches an error from any API.
- Messages carry ids, counts and status codes only, never a token, cookie, address or name ([SE-5](../requirements/non-functional-requirements.md#se-5)).
- An API adds an error of its own only for a failure only it can have (e.g. a write conflict in `InternalApi`), still extending a base kind when one fits.
- `EventsApi` follows the same rule when it comes: its errors extend `BaseApi`'s kinds.

## Conventions

- `fromRawText` / `fromRawJson` build an object from what the cloud sends.
- `with<Field>` returns a copy with one field changed (as `Log#withRegisteredAt` does in `src/lib/logging/`).
- `find…By…` returns the thing, or `null` when there is none; an action on something that is gone throws (`DocumentGoneError`).
- `toLog()` returns what may be logged about an object: ids, counts and status codes, never a secret (SE-5).
- Tests mirror classes one to one, at the same path under `test/lib/` (`base_api/document.js` → `test/lib/remarkable_cloud/base_api/document.test.js`).
