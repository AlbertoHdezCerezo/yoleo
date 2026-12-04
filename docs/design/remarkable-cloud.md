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
| `Account` | `id` (stable across reconnections, [PA-7](../requirements/functional-requirements.md#pa-7)), `email` (to show which account YoLeo uses, [PA-2](../requirements/functional-requirements.md#pa-2); never logged), `fileSystem` | `checkConnectivity()` |
| `FileSystem` | | `topLevelFolder`, `listFolders()`, `findFolderByPath(path)`, `findDocumentById(id)` |
| `Folder` | `id`, `name`, `parentId` | `createFolder(name)`, `upload(file, options)` |
| `Document` | `id`, `name`, `folderId` (null at the top level and in the trash), `inTrash` | `rename(name)`, `moveTo(folder)`, `trash()`, `delete()` |

The constructors check the domain rules only (an id, a name and an e-mail address are not empty), never argument types; a broken rule is a `BaseApi.ArgumentError`. `topLevelFolder` is a getter, and an API overrides it as one. An API may move logic shared by every API into a base class (like `findFolderByPath` on top of `listFolders`).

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
- **Each API is proven by the contract suite**, `behavesLikeAnApi(namespace, { pending })` in `test/support/remarkable_cloud/`: it checks that every class of the namespace extends the matching `BaseApi` class and overrides every abstract member it declares, and that the namespace has its own error of every kind but the shared ones, all named after the namespace. While an API is being built, `pending` lists the members it does not implement yet (`'FileSystem#listFolders'`); a pending member that is implemented, or an entry naming no member, fails the suite, so the list cannot go stale. Each later ticket adds its scenarios to it (download a PDF and find it in its folder, rename it, …), so `InternalApi` will be proven against exactly the same behaviour as `WebApi`.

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

## WebApi

`web_api/` reaches a library through the API behind reMarkable's web app ([#41](https://github.com/AlbertoHdezCerezo/yoleo/issues/41)). How that API behaves is in [`PROTOCOL.md`](../../src/lib/remarkable_cloud/PROTOCOL.md), "Web API".

```
web_api/
  web_api.js                WebApi: the namespace, connect
  errors.js                 WebApi's errors
  account.js                WebApi.Account
  file_system.js  folder.js  document.js
  session.js                Session: the web session and its silent renewal
  http/
    client.js               HttpClient: the only code that sends requests
    response.js             HttpResponse: status, final address, JSON body
  graphql/
    operation.js            GraphqlOperation: one query or mutation
    operations_registry.js  OperationsRegistry: the GraphQL address and every operation YoLeo uses
    client.js               GraphqlClient: runs an operation, renewing the session when signed out
    response.js             GraphqlResponse: what an answer means
```

`WebApi.connect` wires them: one `HttpClient`, shared by the `Session` and the `GraphqlClient`; the account runs its operations through the `GraphqlClient`. The classes that mirror `BaseApi`'s carry `static name = 'WebApi.<Class>'`; the clients, the session and the GraphQL classes are not part of the interface and need no explicit name.

### Connecting

```js
const account = await WebApi.connect({ logger })   // fetch: only for tests
account.id                                         // the user's `sub`
account.email
await account.checkConnectivity()                  // or NetworkError / AccessLostError / ProtocolError
```

There is no pairing code and no token to store. The user signs in at my.remarkable.com once, and the browser keeps a **web session** for app.remarkable.com (the `appSession` cookies). Every request YoLeo sends with `credentials: 'include'` carries it; YoLeo never reads, stores or logs it, and cannot even read it (HttpOnly) ([SE-5](../requirements/non-functional-requirements.md#se-5)).

`connect` asks who is signed in with the `User` operation. Signed out, it renews the session once and asks again; still signed out, it throws `WebApi.AccessLostError` with `reason: 'signed-out'`, and the user signs in at my.remarkable.com again ([PA-5](../requirements/functional-requirements.md#pa-5), [F3](../requirements/use-cases.md#f3)).

### HttpClient

`HttpClient#send({ label, url, method, body })` is the only code that calls `fetch`: always with `credentials: 'include'` and a timeout (30 seconds, redirects and body included), following the redirects. No answer, a timeout or HTTP 5xx is a `WebApi.NetworkError` (retryable); HTTP 404 a `WebApi.ProtocolError`; any other answer comes back as an `HttpResponse`, whose `json()` throws a `ProtocolError` when the body is not JSON.

There is no list of hosts in the code: the manifest's host permissions are what let the browser attach the session, so they decide where YoLeo can go ([SE-6](../requirements/non-functional-requirements.md#se-6)). A test checks that every request goes over HTTPS to a host the manifest grants. Each address is a constant next to its only user: the GraphQL address in the `OperationsRegistry`, the login's addresses in `session.js`.

### GraphQL

Every operation YoLeo sends is a static field of the `OperationsRegistry` (`OperationsRegistry.USER`, …), with the exact text recorded in `operations.json`; a test compares every one of them. Each ticket adds the operations it uses, and only those.

`GraphqlClient#run(operation, variables)` posts a JSON array holding the operation alone, as the web app does, and returns its `data`. What an answer means is the `GraphqlResponse`'s to say: `signedOut`, and otherwise `data`, which throws the error the answer means:

| Answer | Becomes |
|---|---|
| no answer, a timeout, HTTP 5xx | `WebApi.NetworkError` (retryable), from the `HttpClient` |
| HTTP 401, a GraphQL error `UNAUTHENTICATED`, or data the operation says means signed out (`User` answers `{ user: null }`) | signed out: renew the session once and send again; still signed out → `WebApi.AccessLostError`, `reason: 'signed-out'` |
| a GraphQL error with another code (`VALIDATION_ERROR`) | `WebApi.CloudRejectedError`, with the `code` (later tickets turn some into a more precise kind, like `FileTooLargeError`) |
| HTTP 404, a body that is not JSON, not one result, or neither `data` nor `errors` | `WebApi.ProtocolError`: the API changed ([SH-8](../requirements/functional-requirements.md#sh-8)) |

### Session

The session lasts one hour, and API requests never extend it. Only a pass through reMarkable's login renews it, and that login remembers the user for three days after its last use. `Session#renew` requests `app.remarkable.com/api/auth/login?returnTo=%2F` through the `HttpClient` and lets the browser follow the redirects:

| The redirects end at | Then |
|---|---|
| `https://app.remarkable.com/` | renewed: the operation is sent again |
| `https://auth.remarkable.com/u/login/…` | `WebApi.AccessLostError`, `reason: 'signed-out'`: the three days are over or the user signed out |
| anywhere else | `WebApi.ProtocolError` |

- Operations that find YoLeo signed out at the same moment share one renewal.
- An operation is sent again at most once after a renewal, so a renewal that "succeeds" without signing in cannot loop.
- Only `GraphqlClient` renews today. The events address answers 401 when signed out; the ticket that reads it decides whether that renewal moves into a place both share.

### Logs

Every log of the web API has the context `{ area: 'cloud' }`, and holds operation names, statuses, codes and durations only: never a cookie, an e-mail address, a variable or a body ([SE-5](../requirements/non-functional-requirements.md#se-5)).

```
info   graphql User: 200 in 182 ms
info   signed out; renewing the web session
info   web session renewed in 640 ms
warn   web session cannot be renewed: the user must sign in again
error  graphql User: unexpected answer (no data, no errors)
```

### The contract suite

`web_api.test.js` runs `behavesLikeAnApi(WebApi, { pending })`. `pending` lists the members of `FileSystem`, `Folder` and `Document` that later tickets implement; each removes its own, and the milestone is done when the list is empty. `WebApi.FileSystem`, `WebApi.Folder` and `WebApi.Document` exist with their names until then.

## Conventions

- `fromRawText` / `fromRawJson` build an object from what the cloud sends.
- `with<Field>` returns a copy with one field changed (as `Log#withRegisteredAt` does in `src/lib/logging/`).
- `find…By…` returns the thing, or `null` when there is none; an action on something that is gone throws (`DocumentGoneError`).
- `toLog()` returns what may be logged about an object: ids, counts and status codes, never a secret (SE-5).
- Tests mirror classes one to one, at the same path under `test/lib/` (`base_api/document.js` → `test/lib/remarkable_cloud/base_api/document.test.js`).
