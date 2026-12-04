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
    operation.js            GraphqlOperation: the base class of every query or mutation
    operation_definition.js OperationDefinition: what an operation declares
    mixins/                 the DSLs of a static block: GraphqlOperationDefinitionDsl, GraphqlNodeDefinitionDsl
    operations/             UserOperation, FoldersOperation, DocumentOperation, CreateFolderOperation
    query_builder.js        writes an operation's text from its endpoint, arguments and node
    operations_registry.js  OperationsRegistry: the GraphQL address and every operation YoLeo uses
    client.js               GraphqlClient: runs an operation, renewing the session when signed out
    run_context.js          RunContext: what one run of an operation knows, given to every validator
    operation_response.js   OperationResponse: what an answer means, read into nodes
    nodes/                  BaseNode, NodeDefinition; PageInfoNode, PaginatedListNode,
                            UserNode, FolderNode, DocumentNode
    validators/             BaseValidator; PresenceValidator, ExistingFolderValidator, ResultMatchesValidator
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

An operation is a short declaration; everything generic lives once in `graphql/`, so adding an operation, or following a change in the web app, means changing a declaration. Each operation is a subclass of `GraphqlOperation` in `operations/`, declaring itself and its validations in its `static {}` block with the `GraphqlOperationDefinitionDsl` mixin, the way nodes and components do. Operations are never instantiated: the client runs the classes. Every one YoLeo sends is in the `OperationsRegistry` (`OperationsRegistry.CREATE_FOLDER` is `CreateFolderOperation`). Each ticket adds the operations it uses, and only those.

```js
export class CreateFolderOperation extends GraphqlOperation {
  static {
    this.mutation('CreateFolder')                                          // or this.query(name)
    this.endpoint('createFolder', { input: 'CreateFolderInput!' })         // the server's function and its arguments' types
    this.variables(({ name, parentId }) => ({ input: { name, parentId } })) // only when the input is shaped differently
    this.returns(FolderNode)                                               // the node it answers
    this.validatesPresenceOf('name')                                       // validators: before it starts, in order
    this.validatesExistingFolder('parentId')
    this.validatesResultMatches('name', 'parentId')                        // and after it ends
  }
}
```

`query` or `mutation` names the envelope and chooses the first word of the text; `endpoint` names the server's function the operation calls, which is what the server runs (in GraphQL terms, its root field: every call goes to the same address). The answer comes back under the endpoint's name. `this.returns(DocumentNode, { nullable: true })` makes null a valid answer (`Document` answers null for a document that is not in the cloud); without it null is a `ProtocolError`. `this.signedOutWhen(...)` says when data means signed out (`User` answers `{ user: null }`). The class's `operationName` is the declared name, used in the request and the logs.

**Generated text.** The text of an operation is generated from its declaration and the fields of its node (`query_builder.js`), on one line: `query Document($id: String!) { document(id: $id) { __typename id name parentId } }`. YoLeo asks only for the fields it reads, and only for fields seen in an answer recorded in `operations.json`; a test reads each recorded answer with the operation's node (`User`, recorded only signed out, is checked against the web app's recorded query). The server accepts our own text (PROTOCOL.md, "Signing in").

**Nodes.** A node declares the API's object YoLeo reads in its `static {}` block, with the `GraphqlNodeDefinitionDsl` mixin, the way a component declares itself (`docs/design/components.md`):

```js
export class FolderNode extends BaseNode {
  static {
    this.typename('Folder')                             // checked against __typename
    this.field('id', String)                            // String (never empty), Number, Boolean,
    this.field('name', String)                          // a node class for a nested node,
    this.field('parentId', String, { nullable: true })  // or [NodeClass] for a list
  }
}
```

The declarations go into the class's `NodeDefinition` (`FolderNode.definition`), which a subclass starts as a copy of its parent's. `Node.fromGraphql(json)` reads an answer into a frozen instance and throws a `WebApi.ProtocolError` ([SH-8](../requirements/functional-requirements.md#sh-8)) on a missing field, a field of another type or another `__typename`; a field is never null unless `nullable`. Nodes carry the API's own meanings (`FolderNode#isAtTopLevel` for a parent `null` or `"root"`, `isInTrash`, `FolderNode.outsideTrash(nodes)`, `DocumentNode#folderId`), so the domain classes never read JSON nor know `'root'` or `'trash'`.

**Pagination** is a node like any other: `PaginatedListNode.of(FolderNode)` reads `{ nodes, pageInfo: { hasNext, count, offset } }` (one class per item kind, its own typename unchecked). `list.nodes`, `list.hasNext` and `list.next(limit)` (the variables of the next page) are all a caller uses.

**Running.** `GraphqlClient#run(operation, input)` runs the operation's validators of before it starts, in order, stopping at the first failure with nothing sent; then posts a JSON array holding the operation alone, as the web app does; then runs its validators of after it ends, on the result, and returns it: a node, or null when the operation is `nullable`. `runAllPages(operation, { limit })` runs a paginated operation from offset 0 until the last page and returns every page. What an answer means is the `OperationResponse`'s to say: it reads the body once; `signedOut` is checked first, then `result`, where an error wins over data that comes with it:

| Answer | Becomes |
|---|---|
| no answer, a timeout, HTTP 5xx | `WebApi.NetworkError` (retryable), from the `HttpClient` |
| HTTP 401, a GraphQL error `UNAUTHENTICATED` (even when it comes with data: a signed-out `Document` answers `{ document: null }` and the error together, and the error wins), or data the operation says means signed out (`User` answers `{ user: null }`) | signed out: renew the session once and send again; still signed out → `WebApi.AccessLostError`, `reason: 'signed-out'` |
| a GraphQL error with another code (`VALIDATION_ERROR`) | `WebApi.CloudRejectedError`, with the `code` (later tickets turn some into a more precise kind, like `FileTooLargeError`) |
| the endpoint's answer null, for a `nullable` operation | `null` |
| HTTP 404, a body that is not JSON, not one result, neither `data` nor `errors`, the endpoint's answer missing or null, or not the operation's node | `WebApi.ProtocolError`: the API changed ([SH-8](../requirements/functional-requirements.md#sh-8)) |

**Validators.** Each `validates…` method of the DSL adds a validator, an instance of a `BaseValidator` subclass in `validators/`, built with its options. Every validator has the same interface:

```js
export class PresenceValidator extends BaseValidator {
  constructor (key) { super(); this.key = key }     // what the rule is: its options

  validate (context) {                               // what is checked: the RunContext of this run
    if (!context.input[this.key]) return `${this.key} must not be empty`
  }
}
```

- `validate(context)` takes the `RunContext` whole and reads what it needs from it (`context.input`, `context.result`, …); it returns what is wrong, or nothing, may be async, and never throws.
- The context is always a `RunContext`, frozen and with the same properties for every validator: `input` (what the caller passed to `run`), `result` (null until the endpoint answered), `graphqlClient` (to send the operations a validator needs) and `operations` (the `OperationsRegistry`). The registry is passed rather than imported: every operation imports the validators through the DSL, so a validator importing an operation would make an import cycle.
- `static on` says when it runs: `BEFORE_OPERATION_STARTS` (the default) or `AFTER_OPERATION_ENDS`.
- `GraphqlOperation.validate(moment, context)` runs that moment's validators in order, stops at the first failure, and decides what it means: before the operation starts, `BaseApi.ArgumentError` (the caller asked for something invalid, and nothing is sent); after it ends, `WebApi.ProtocolError` (the server did something else, [SH-8](../requirements/functional-requirements.md#sh-8)). The message names the operation: `graphql CreateFolder: folder c044… is no longer in the cloud`.

The validators:

- `validatesPresenceOf(key)` (`PresenceValidator`): the value is not empty;
- `validatesExistingFolder(key)` (`ExistingFolderValidator`): the value is `'root'`, or a folder outside the trash. Unless it is `'root'`, it costs requests: it lists every folder with `Folders` (one request per 100 folders) before the operation is sent. A folder trashed between that listing and the write cannot be caught, and the API does not check;
- `validatesResultMatches(...keys)` (`ResultMatchesValidator`, after the operation ends): the result holds each value as it was sent.

Every failure is logged by the `GraphqlClient`: messages name operations, fields and ids, never a value sent or answered ([SE-5](../requirements/non-functional-requirements.md#se-5)).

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

### File system

`WebApi.FileSystem` and `WebApi.Folder` ([#54](https://github.com/AlbertoHdezCerezo/yoleo/issues/54)) are how YoLeo offers the user their folders, creates the missing ones ([UC8](../requirements/use-cases.md#uc8), [UC25](../requirements/use-cases.md#uc25)) and finds a document it sent again ([UC23](../requirements/use-cases.md#uc23), [DM-1](../requirements/functional-requirements.md#dm-1)):

```js
const fs = account.fileSystem
await fs.listFolders()                       // WebApi.Folder[]: every folder not in the trash
fs.topLevelFolder                            // the top level, as a folder
await fs.findFolderByPath('/Books/Novels')   // the Folder at that path, or null
const novels = await books.createFolder('Novels')
await fs.findDocumentById(id)                // the Document, or null when it is not in the cloud
```

**The privacy boundary ([SH-6](../requirements/functional-requirements.md#sh-6)).** YoLeo may list and create folders, but never reads, keeps or shows a document it did not create, not even its name. `listFolders` reads the `Folders` query, which answers folders only, so no document is ever requested or received; a document is only read by an id YoLeo already holds (`Document`). There is no way to list documents.

**The top level.** `topLevelFolder` is `WebApi.Folder({ id: 'root', name: 'My files', parentId: null })`: `'root'` is the web API's id for it in writes, and "My files" what the web app calls it. Items at the top level have `parentId` (folders) or `folderId` (documents) null, as the web API reads them and as `BaseApi` says.

**The trash.** An item in the trash has `parentId: "trash"`; a folder inside a trashed folder keeps its own parent. `listFolders` leaves out every folder that is in the trash or under a trashed folder. A document in the trash is found, with `inTrash: true` and `folderId: null`.

**Listing.** `Folders` is read 100 at a time, until `hasNext` is false: one request per 100 folders.

**Finding by path.** Written once in `BaseApi.FileSystem`, on top of `listFolders()`, so every API has it (the contract suite does not ask an API for it):

- the path is folder names from the top, separated by `/` (`'/Books/Novels'`; `'/'` is the top level);
- names match exactly, level by level;
- when a level has two folders with the same name, the one with the smallest id is used and a warning is logged, so the answer is always the same;
- a missing level gives `null`. Creating the missing folders of a path (UC8) is decided above the library, with `findFolderByPath` and `createFolder`.

**Creating a folder.** The web API creates a folder under any parent id, even one that does not exist or is in the trash, where the user would never see it. `createFolder` is one `run` of `CreateFolder`, with `parentId` (`'root'` at the top level), whose validations:

1. refuse an empty name before any request (`BaseApi.ArgumentError`): the API answers it with a generic server error;
2. unless it is the top level, check that the folder it is called on is still among the folders outside the trash (`Folders`), so neither deleted nor in the trash; otherwise `BaseApi.ArgumentError` and nothing is created. `FolderDetails` cannot do this check: it answers a trashed folder exactly like a top-level one;
3. check the answer is a folder with that name and parent, or throw `WebApi.ProtocolError`.

**Finding a document.** `findDocumentById` reads `Document`. An id the cloud does not know gives `null` ([DM-10](../requirements/functional-requirements.md#dm-10)); so does a folder's id, because the web API answers both the same way, and YoLeo only asks for documents it sent.

### Logs

Every log of the web API has the context `{ area: 'cloud' }`, and holds operation names, statuses, codes, counts, ids and durations only: never a cookie, an e-mail address, a folder or document name, a variable or a body ([SE-5](../requirements/non-functional-requirements.md#se-5)).

```
info   graphql User: 200 in 182 ms
info   listed 12 folders in 1 request
warn   2 folders named the same at /; using c044…
info   created folder c044… inside b7d2…
warn   graphql CreateFolder: folder c044… is no longer in the cloud
info   document 9f1c…: not in the cloud
info   signed out; renewing the web session
info   web session renewed in 640 ms
warn   web session cannot be renewed: the user must sign in again
error  graphql User: unexpected answer (no data, no errors)
```

### The contract suite

`web_api.test.js` runs `behavesLikeAnApi(WebApi, { pending })`. `pending` lists the members of `Folder` and `Document` that later tickets implement; each removes its own, and the milestone is done when the list is empty.

The tests answer `fetch` with `webCloudStub` (`test/support/remarkable_cloud/`), a stand-in for the web API with a small library seeded per test (`{ id, type, name, parentId }` items). It answers each operation in the recorded shape (its own spec compares every answer with `operations.json`), with the web API's lack of checks (a `CreateFolder` under a missing parent succeeds), so the tests prove YoLeo checks first. `cloud.requests` holds what was sent and `cloud.library` the library after the test. Each ticket adds the operations it uses.

## Conventions

- `fromRawText` / `fromRawJson` build an object from what the cloud sends. In the web API, only nodes read JSON, with `fromGraphql` (`FolderNode.fromGraphql`); the domain classes build from a node with `fromNode` (`WebApi.Folder.fromNode`).
- `with<Field>` returns a copy with one field changed (as `Log#withRegisteredAt` does in `src/lib/logging/`).
- `find…By…` returns the thing, or `null` when there is none; an action on something that is gone throws (`DocumentGoneError`).
- `toLog()` returns what may be logged about an object: ids, counts and status codes, never a secret (SE-5).
- Tests mirror classes one to one, at the same path under `test/lib/` (`base_api/document.js` → `test/lib/remarkable_cloud/base_api/document.test.js`).
