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
| `FileSystem` | | `topLevelFolder`, `listFolders()`, `findFolderByPath(path)`, `findDocumentById(id)`, `findDocumentsByIds(ids)` |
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
| `AccessLostError` | YoLeo cannot reach the account any more: the web login ran out and cannot be renewed, the browser is signed in to another account, or (later) the pairing was withdrawn; `reason` says which | no | [F3](../requirements/use-cases.md#f3): connect again ([PA-5](../requirements/functional-requirements.md#pa-5)) |
| `ProtocolError` | an answer YoLeo does not understand ([SH-8](../requirements/functional-requirements.md#sh-8)) | no | [F4](../requirements/use-cases.md#f4): YoLeo's own error, with the support link |
| `CloudRejectedError` | the cloud refused a request and said why | no | the reason |
| `FileTooLargeError` | the file is over the cloud's limit ([DL-18](../requirements/functional-requirements.md#dl-18)) | no | the limit |
| `DocumentGoneError` | the document is no longer in the cloud ([DM-10](../requirements/functional-requirements.md#dm-10)) | no | marked as gone |
| `ArgumentError` | YoLeo called the library wrongly; shared by every API, so it has no per-API version (the base classes' own checks throw it) | no | (a bug) |
| `NotImplementedError` | an API does not implement a member of `BaseApi`; thrown by `BaseApi` itself, so it has no per-API version | no | (a bug) |

- `CloudError` is only the parent of every kind: an API has no `CloudError` of its own, because its errors extend the base kinds, not it. So `WebApi.CloudError` (like `WebApi.ArgumentError` and `WebApi.NotImplementedError`) is inherited from `BaseApi` and matches an error from any API.
- Messages carry ids, counts and status codes only, never a token, cookie, address or name ([SE-5](../requirements/non-functional-requirements.md#se-5)).
- An API adds an error of its own only for a failure only it can have (e.g. a write conflict in `InternalApi`), still extending a base kind when one fits.
- `EventsApi` follows the same rule: its errors extend `BaseApi`'s kinds (see "EventsApi").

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
    operations/
      base_operation.js     BaseOperation: the base class of every query or mutation
      definition.js         OperationDefinition: what an operation declares
      mixins/operation_definition_dsl.js
                            OperationDefinitionDsl: the DSL of its static block, built with definitionDsl
                            (docs/design/declarations.md)
      *_operation.js        UserOperation, FoldersOperation, DocumentOperation, CreateFolderOperation,
                            LibraryGenerationOperation, GenerateUploadUrlOperation, CompleteUploadOperation,
                            RenameFileOperation, MoveFilesOperation, DeleteFilesRecursivelyOperation
      index.js              the Operations registry, written by scripts/registries.js (not committed)
    query_builder.js        writes an operation's text from its endpoint, arguments and node
    client.js               GraphqlClient: runs an operation, renewing the session when signed out; the GraphQL address
    operation_response.js   OperationResponse: what an answer means, read into nodes
    nodes/
      base_node.js          BaseNode: the base class of every node
      definition.js         NodeDefinition, NodeField: what a node declares
      mixins/node_definition_dsl.js
                            NodeDefinitionDsl: the DSL of its static block, built with definitionDsl
      *_node.js             PageInfoNode, PaginatedListNode, UserNode, FolderNode, DocumentNode,
                            LibraryGenerationNode, UploadUrlNode, RenamedDocumentNode, MovedDocumentNode
```

`WebApi.connect` wires them: one `HttpClient`, shared by the `Session` and the `GraphqlClient`; the account runs its operations through the `GraphqlClient`, and its folders PUT files to storage through the `GraphqlClient`'s `HttpClient` (`graphqlClient.httpClient`), the one request that is not an operation. The classes that mirror `BaseApi`'s carry `static name = 'WebApi.<Class>'`; the clients, the session and the GraphQL classes are not part of the interface and need no explicit name.

### Connecting

```js
const account = await WebApi.connect({ logger })   // fetch: only for tests
account.id                                         // the user's `sub`
account.email
await account.checkConnectivity()                  // or NetworkError / AccessLostError / ProtocolError
```

There is no pairing code and no token to store. The user signs in at my.remarkable.com once, and the browser keeps a **web session** for app.remarkable.com (the `appSession` cookies). Every request YoLeo sends with `credentials: 'include'` carries it; YoLeo never reads, stores or logs it, and cannot even read it (HttpOnly) ([SE-5](../requirements/non-functional-requirements.md#se-5)).

`connect` asks who is signed in with the `User` operation. Signed out, it renews the session once and asks again; still signed out, it throws `WebApi.AccessLostError` with `reason: 'signed-out'`, and the user signs in at my.remarkable.com again ([PA-5](../requirements/functional-requirements.md#pa-5), [F3](../requirements/use-cases.md#f3)).

### Checking connectivity

`account.checkConnectivity()` ([#140](https://github.com/AlbertoHdezCerezo/yoleo/issues/140)) is the daily check of [UC46](../requirements/use-cases.md#uc46) (and the one on demand of [UC45](../requirements/use-cases.md#uc45)): YoLeo can still reach **this** account, and the cloud still answers the way YoLeo reads it. reMarkable's web API is unofficial and can change without notice, so this is how YoLeo notices within a day that it no longer understands an answer ([SH-8](../requirements/functional-requirements.md#sh-8)). It reads, in order, stopping at the first failure:

1. **`User`**: still signed in (signed out, the `GraphqlClient` renews the session once). The answer's `sub` must be the account's `id` ([PA-7](../requirements/functional-requirements.md#pa-7)); otherwise `WebApi.AccessLostError` with `reason: 'another-account'`, and nothing more is read.
2. **`LibraryGeneration`** (`limit: 1`): the library's generation is still a whole number.
3. **`Folders`** with `limit: 1, offset: 0`: one folder, or none, read like any listing. Only folders are read ([SH-6](../requirements/functional-requirements.md#sh-6)); no document is ever asked for.

Each read already turns an answer YoLeo does not understand into a `ProtocolError`, and no answer or a 5xx into a `NetworkError`, so the caller tells the failures apart by the error's kind and `reason`:

| Thrown | Means | For the user |
|---|---|---|
| `NetworkError` | no network, a timeout, a 5xx | [F1](../requirements/use-cases.md#f1): try again later |
| `AccessLostError`, `reason: 'signed-out'` | the web login is over and cannot be renewed | [F3](../requirements/use-cases.md#f3): sign in again |
| `AccessLostError`, `reason: 'another-account'` | the browser is signed in to another reMarkable account | sign in with the right account, or connect YoLeo again |
| `ProtocolError` | an answer YoLeo no longer understands | [F4](../requirements/use-cases.md#f4): YoLeo's own error |

**Another account.** The sync protocol's token was tied to one account; the web session is not. YoLeo acts as whoever is signed in to app.remarkable.com in the browser, so if the user signs in there with another reMarkable account, every request goes to that account's library. Only this check compares the signed-in user with the account YoLeo connected today: reads and writes do not, so a download between a switch of account and the next check goes to the other library. Neither account's id nor e-mail address is logged ([SE-5](../requirements/non-functional-requirements.md#se-5)).

### HttpClient

`HttpClient#send({ label, url, method, body, contentType, credentials, timeoutMs })` is the only code that calls `fetch`, but for the event stream (see "EventsApi"). It sends with `credentials: 'include'` and a timeout (30 seconds, redirects and body included) unless told otherwise, following the redirects; only the PUT of an uploaded file says otherwise (see "Uploading"). No answer, a timeout or HTTP 5xx is a `WebApi.NetworkError` (retryable); HTTP 404 a `WebApi.ProtocolError`; any other answer comes back as an `HttpResponse`, whose `json()` throws a `ProtocolError` when the body is not JSON.

There is no list of hosts in the code: the manifest's host permissions are what let the browser attach the session, so they decide where YoLeo can go ([SE-6](../requirements/non-functional-requirements.md#se-6)). The exceptions are the hosts of the addresses the API hands out: the event stream's, so `EventsApi` refuses any other, and storage's, so `Folder#upload` refuses any other. A test checks that every request goes over HTTPS to a host the manifest grants. Each address is a constant next to its only user: the GraphQL address in `graphql/client.js`, the login's addresses in `session.js`.

### GraphQL

An operation is a short declaration; everything generic lives once in `graphql/`, so adding an operation, or following a change in the web app, means changing a declaration. The GraphQL layer only sends operations and reads their answers into nodes: it holds no rule of YoLeo's. What a value means (`'root'`, `'trash'`) and what must be checked before or after a write is the domain classes' to say (`WebApi.Folder`, `WebApi.FileSystem`, `WebApi.Document`; see "File system"). Each operation is a subclass of `BaseOperation` in `operations/`, declaring itself in its `static {}` block with the `OperationDefinitionDsl` mixin, the way nodes and components do. Operations are never instantiated: the client runs the classes. Every `*_operation.js` file in `operations/` is in the `Operations` registry, so adding an operation is adding its file: `scripts/registries.js` writes `operations/index.js` from the folder's file names (not committed; see "Registration, stories and tests" in `docs/design/components.md` for when it runs), and callers import it as a namespace (`import * as Operations from './graphql/operations/index.js'`; `Operations.CreateFolder` is `CreateFolderOperation`). A file there must be named `<name>_operation.js` and export `<Name>Operation`; the registry leaves out `base_operation.js`, the base class kept next to them, and the files that do not end in `_operation.js` (`definition.js`, `mixins/`). Each ticket adds the operations it uses, and only those; the stub's answer to each (`test/support/remarkable_cloud/web_cloud_stub.js`) and its recording in `operations.json` are added with it.

```js
export class CreateFolderOperation extends BaseOperation {
  static {
    this.mutation('CreateFolder')                                          // or this.query(name)
    this.endpoint('createFolder', { input: 'CreateFolderInput!' })         // the server's function and its arguments' types
    this.variables(({ name, parentId }) => ({ input: { name, parentId } })) // only when the input is shaped differently
    this.returns(FolderNode)                                               // the node it answers
  }
}
```

`query` or `mutation` names the envelope and chooses the first word of the text; `endpoint` names the server's function the operation calls, which is what the server runs (in GraphQL terms, its root field: every call goes to the same address). The answer comes back under the endpoint's name. `this.returns(String)` declares an endpoint that answers a plain value instead of a node (`completeUpload` answers the new document's id): its text has no selection, and the answer is read like a node's `String` field, so an empty or non-string value is a `ProtocolError`. The endpoint's answer is read with the same `NodeField` a node's fields are. `this.returns(DocumentNode, { nullable: true })` makes null a valid answer (`Document` answers null for a document that is not in the cloud); without it null is a `ProtocolError`. `this.signedOutWhen(...)` says when data means signed out (`User` answers `{ user: null }`). The class's `operationName` is the declared name, used in the request and the logs.

**Generated text.** The text of an operation is generated from its declaration and the fields of its node (`query_builder.js`), on one line: `query Document($id: String!) { document(id: $id) { __typename id name parentId } }`. YoLeo asks only for the fields it reads, and only for fields seen in an answer recorded in `operations.json`; a test reads each recorded answer with the operation's node (`User`, recorded only signed out, is checked against the web app's recorded query). The server accepts our own text (PROTOCOL.md, "Signing in").

**Lists, unions and numbers.** What an endpoint answers is declared like a node's field, and read with the same `NodeField`. `this.returns([RenamedDocumentNode], { union: true })` declares a list answered through a union: `updateFiles` answers the files it changed, documents or folders, and only `__typename` can be asked of a union itself, so the node's fields go in an inline fragment on its typename, as the web app writes them: `updateFiles(ids: $ids, input: $input) { __typename ... on Document { id name } }`. An item of another kind (a `Folder`) is a `ProtocolError`, as for any node whose kind is checked. `this.returns(Number)` declares a plain whole number (`deleteFilesRecursively` answers how many items it deleted): no selection, and a value `Number.isSafeInteger` refuses is a `ProtocolError`.

**Nodes.** A node declares the API's object YoLeo reads in its `static {}` block, with the `NodeDefinitionDsl` mixin, the way a component declares itself (`docs/design/components.md`):

```js
export class FolderNode extends BaseNode {
  static {
    this.typename('Folder')                             // checked against __typename
    this.field('id', String)                            // String (never empty), Number (whole
    this.field('name', String)                          // and exact), Boolean, a node class for
    this.field('parentId', String, { nullable: true })  // a nested node, or [NodeClass] for a list
  }
}
```

The declarations go into the class's `NodeDefinition` (`FolderNode.definition`), which a subclass starts as a copy of its parent's. `Node.fromGraphql(json)` reads an answer into a frozen instance and throws a `WebApi.ProtocolError` ([SH-8](../requirements/functional-requirements.md#sh-8)) on a missing field, a field of another type or another `__typename`; a field is never null unless `nullable`. A `Number` is a whole number that `Number.isSafeInteger` accepts, so a 16-digit generation is compared exactly; a string, a fraction or a larger number is a `ProtocolError`. Nodes are payload wrappers only: they hold their fields as the API sends them (a folder's `parentId` is `null`, `"root"` or `"trash"` as answered), and the domain classes build from them with `fromNode` and decide what the values mean, so they never read JSON.

**Pagination** is a node like any other: `PaginatedListNode.of(FolderNode)` reads `{ nodes, pageInfo: { hasNext } }` (one class per item kind, its own typename unchecked). `list.nodes` and `list.hasNext` are all a caller uses. `GraphqlClient#runAllPages` counts each offset from the one it sent, never from the answer, stops at the last page or at a page with no items, and fails with a `ProtocolError` when a page repeats the one before (the API ignored the offset), so a paginated read always ends.

**Running.** `GraphqlClient#run(operation, input)` posts a JSON array holding the operation alone, as the web app does, and returns its result: a node, or null when the operation is `nullable`. `runEach(operation, inputs)` posts the operation once per input in one JSON array, which the API answers in the same order, and returns one result per input; `run` is `runEach` with one input. It does not split: the caller decides how many go in one request. The request stands or falls as a whole: an error in any answer fails it, and signed out in any answer, the session is renewed and the whole request sent again once. `runAllPages(operation, { limit })` runs a paginated operation from offset 0 until the last page and returns every page. What an answer means is the `OperationResponse`'s to say: it reads the body once; `signedOut` is checked first, then `result`, where an error wins over data that comes with it:

| Answer | Becomes |
|---|---|
| no answer, a timeout, HTTP 5xx | `WebApi.NetworkError` (retryable), from the `HttpClient` |
| HTTP 401, a GraphQL error `UNAUTHENTICATED` (even when it comes with data: a signed-out `Document` answers `{ document: null }` and the error together, and the error wins), or data the operation says means signed out (`User` answers `{ user: null }`) | signed out: renew the session once and send again; still signed out → `WebApi.AccessLostError`, `reason: 'signed-out'` |
| a GraphQL error with another code (`VALIDATION_ERROR`) | `WebApi.CloudRejectedError`, with the `code` (later tickets turn some into a more precise kind, like `FileTooLargeError`) |
| the endpoint's answer null, for a `nullable` operation | `null` |
| HTTP 404, a body that is not JSON, not one result per operation sent, neither `data` nor `errors`, the endpoint's answer missing or null, or not the operation's node | `WebApi.ProtocolError`: the API changed ([SH-8](../requirements/functional-requirements.md#sh-8)) |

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
- `GraphqlClient` and `EventsApi`'s listener renew through the same `Session`: the events address answers 401 when signed out, and the listener renews once and asks again.

### File system

`WebApi.FileSystem` and `WebApi.Folder` ([#54](https://github.com/AlbertoHdezCerezo/yoleo/issues/54)) are how YoLeo offers the user their folders, creates the missing ones ([UC8](../requirements/use-cases.md#uc8), [UC25](../requirements/use-cases.md#uc25)) and finds a document it sent again ([UC23](../requirements/use-cases.md#uc23), [DM-1](../requirements/functional-requirements.md#dm-1)):

```js
const fs = account.fileSystem
await fs.listFolders()                       // WebApi.Folder[]: every folder not in the trash
fs.topLevelFolder                            // the top level, as a folder
await fs.findFolderByPath('/Books/Novels')   // the Folder at that path, or null
const novels = await books.createFolder('Novels')
await fs.findDocumentById(id)                // the Document, or null when it is not in the cloud
await fs.findDocumentsByIds(ids)             // a Document or null per id, in the order of ids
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

**Creating a folder.** The web API creates a folder under any parent id, even one that does not exist or is in the trash, where the user would never see it. So `createFolder`:

1. refuses a blank name (empty or only spaces) before any request (`BaseApi.ArgumentError`): the API answers an empty one with a generic server error;
2. unless it is the top level, checks that the folder it is called on is still in `listFolders()`, so neither deleted nor in the trash; otherwise `BaseApi.ArgumentError` and nothing is created. This costs requests: one `Folders` request per 100 folders before the write. A folder trashed between that listing and the write cannot be caught, and the API does not check. `FolderDetails` cannot do this check: it answers a trashed folder exactly like a top-level one;
3. sends `CreateFolder` with `parentId` (`'root'` at the top level) and checks the answer is a folder with that name and parent, or throws `WebApi.ProtocolError`.

**Finding a document.** `findDocumentById` reads `Document`. An id the cloud does not know gives `null` ([DM-10](../requirements/functional-requirements.md#dm-10)); so does a folder's id, because the web API answers both the same way, and YoLeo only asks for documents it sent.

**Finding several documents.** `findDocumentsByIds(ids)` ([#60](https://github.com/AlbertoHdezCerezo/yoleo/issues/60)) reads `Document` once per id with `runEach`, `WebApi.FileSystem.DOCUMENTS_PER_REQUEST` (25) ids per request at most, one request after another. 25 is not a measured limit of the API: the recording sent fewer. It returns, in the order of `ids`, each document as it is now, able to act (in the trash: `inTrash: true`, `folderId: null`), or `null` when it is no longer in the cloud or is a folder, as `findDocumentById` does. An id given twice is read once and returned in both places; no ids send no request. An unknown id is not an error; any failure fails the whole call, with the usual kinds.

**Catching up with other devices.** The user also renames, moves, trashes and deletes documents on the tablet, and YoLeo's list of documents follows ([DM-11](../requirements/functional-requirements.md#dm-11), [UC32](../requirements/use-cases.md#uc32)). `EventsApi` says *when* something changed and which ids (see "EventsApi"); the Documents manager then calls `findDocumentsByIds` with those ids, or with every id it holds when YoLeo opens or the change is incomplete (`complete: false`), and compares the answer with what it last knew: a `null` is a document gone ([DM-10](../requirements/functional-requirements.md#dm-10)). Only YoLeo's own ids are read ([SH-6](../requirements/functional-requirements.md#sh-6)). The library keeps no state for this and takes no cursor ([MA-5](../requirements/non-functional-requirements.md#ma-5)): the caller already holds what it knew, so comparing is its job.

### Uploading

`WebApi.Folder#upload` ([#57](https://github.com/AlbertoHdezCerezo/yoleo/issues/57)) sends a PDF or an EPUB to a folder as a new document, the outcome the user asked for ([DL-10](../requirements/functional-requirements.md#dl-10), [UC8](../requirements/use-cases.md#uc8)):

```js
const document = await folder.upload(file, {
  name: 'Dune',                                 // the file's own name without its extension unless given
  onProgress: (fraction) => bar.set(fraction)   // 0 before the file is sent, 1 once the document is made
})
document   // WebApi.Document({ id, name: 'Dune', folderId: folder.id (null at the top level), inTrash: false })
```

reMarkable's server writes the document's files itself, so YoLeo never builds a cloud file and cannot undo another device's change ([SH-7](../requirements/functional-requirements.md#sh-7)). But the API checks almost nothing (PROTOCOL.md, "Writing"), so `upload`:

1. **checks the file, before any request**, each rule a named `validate…` method: its `type` is `application/pdf` or `application/epub+zip` ([DL-3](../requirements/functional-requirements.md#dl-3)); it is not empty; its first bytes match its type (`%PDF-`, or a ZIP header `PK\x03\x04`), which only catches a caller that gave the wrong type; it is at most `WebApi.FILE_SIZE_LIMIT` (209,715,200 bytes, 200 MiB), otherwise `WebApi.FileTooLargeError` with `size` and `limit` so the user is told both ([DL-18](../requirements/functional-requirements.md#dl-18), [PE-3](../requirements/non-functional-requirements.md#pe-3)); and the name is not blank. Every other failure is `BaseApi.ArgumentError`;
2. **checks the folder** is still in `listFolders()`, unless it is the top level, as `createFolder` does: the API would put the document under a missing or trashed parent, out of the user's sight;
3. runs **`GenerateUploadUrl`** with the content type and size. The address must be HTTPS on `storage.googleapis.com`, otherwise `WebApi.ProtocolError` before anything is sent: a new host is noticed and granted on purpose, as the event stream's is;
4. **PUTs** the file there through the `HttpClient` (below);
5. runs **`CompleteUpload`** with `fileName: '<name>.pdf'` (or `.epub`), the content type and `parentId` (`'root'` at the top level). The answer is the new id: `returns(String)` makes an empty or non-string one a `ProtocolError`;
6. returns the `Document` built from what was sent and the id. It is not read back: the id is the cloud's confirmation, and the document is only readable about a second later.

Signed out during either operation, the `GraphqlClient` renews the session once and sends it again. Nothing is retried after a failed PUT: a new attempt starts again from step 1, with a new address.

**The PUT** is the one request to the cloud that is not a GraphQL operation, so the folder sends it through the `HttpClient` its `GraphqlClient` sends with (`graphqlClient.httpClient.send`), rather than being handed an `HttpClient` of its own: no class in between carries a client it does not use. It goes with `method: 'PUT'`, the file as the body and its own content type, and:

- **no credentials** (`credentials: 'omit'`): the signed address, sent exactly as answered, is the only key storage needs. The browser sets `content-length` from the file;
- **its own timeout**, longer than the 30 seconds of every other request: 30 seconds plus 1 second per 256 KiB, as if the line sent at least 256 KiB a second (about 14 minutes for 200 MiB). `fetch` cannot tell how much of a body is sent, so a slow line cannot be told from a dead one;
- the outcome: no answer, the timeout or 5xx → `NetworkError` and 404 → `ProtocolError`, from the `HttpClient`; then 403 → `NetworkError`, as the signed address expired after 300 seconds and starting again fixes it; any other status but 200 → `ProtocolError`;
- the log line `storage PUT storage.googleapis.com: 200 in 2412 ms`: the host only, never the address ([SE-5](../requirements/non-functional-requirements.md#se-5)).

**Progress.** `onProgress` gets 0 before the PUT and 1 once the document is made. How much of the file is sent is not reported yet: only `XMLHttpRequest` can tell, and Chrome's service worker does not have it, so it is left for when the pipeline decides where the upload runs.

**Hosts ([SE-6](../requirements/non-functional-requirements.md#se-6)).** The manifest grants only reMarkable's upload buckets, `https://storage.googleapis.com/rm-client-file-imports-*/*` (the recorded one is `rm-client-file-imports-eu-4667`), for Chromium and Firefox.

**Where it runs.** The technical design's O4 split the upload so a device token could stay in the background. With the web API there is no token to hand around: every request carries the browser's login cookie, so O4 no longer applies and `upload` is one call that runs wherever the caller holds the file. Which extension context that is is decided by the ticket that wires the pipeline, which must also check that the cookie reaches `app.remarkable.com` and the PUT reaches `storage.googleapis.com` from there.

### Document actions

`WebApi.Document` ([#59](https://github.com/AlbertoHdezCerezo/yoleo/issues/59)) implements the four actions `BaseApi.Document` declares, so the user tidies the documents YoLeo sent without picking up the tablet ([UC27](../requirements/use-cases.md#uc27), [UC28](../requirements/use-cases.md#uc28), [UC30](../requirements/use-cases.md#uc30)):

```js
const document = await fs.findDocumentById(id)
const renamed = await document.rename('Dune (2021)')    // DM-5
const moved = await renamed.moveTo(novels)              // DM-3: folderId novels.id
const atTop = await moved.moveTo(fs.topLevelFolder)     // folderId null
const trashed = await atTop.trash()                     // DM-6: inTrash true, folderId null
await trashed.delete()                                  // DM-8: gone for good
```

A `Document` is a value: each action returns a new one, able to act in turn, and leaves the old one unchanged. It holds only what it uses, the `GraphqlClient` and the `Logger`; `findDocumentById`, `Folder#upload` and each action build it with them, so a document from any of them can act. One document per call: a batch ([R2](../requirements/use-cases.md#r2)) is the caller running one call per document, so one failure never stops the others. reMarkable's server applies each change itself, so YoLeo cannot undo what the tablet changed at the same moment ([SH-7](../requirements/functional-requirements.md#sh-7)).

Every action turns a `NOT_FOUND` answer ("Files not found: <id>") into `WebApi.DocumentGoneError`, with the `CloudRejectedError` as `cause` ([DM-10](../requirements/functional-requirements.md#dm-10)), and checks the answer is that one document with the change made, otherwise `WebApi.ProtocolError` ([SH-8](../requirements/functional-requirements.md#sh-8)). The API answers what it did instead of failing in more cases than these (PROTOCOL.md, "Writing"), so:

- **`rename(name)`** refuses a blank name before any request (`BaseApi.ArgumentError`): the API answers an empty one with a 500. Then `RenameFile`; the answer must have the new name.
- **`moveTo(folder)`** asks the folder to check it is still in `listFolders()` (`Folder#validateIsStillInTheCloud`, which `createFolder` and `upload` call too, and which reads nothing for the top level); otherwise `BaseApi.ArgumentError` and nothing is moved. The API would move the document under a missing or trashed parent, or under a document, out of the user's sight. Then `MoveFiles` with the folder's id, `"root"` at the top level; the answer's parent must be the folder (`"root"` or null at the top level). It also moves a document out of the trash.
- **`trash()`** is `MoveFiles` into `"trash"`; the answer's parent must be `"trash"`.
- **`delete()`**:
  1. **reads the document first** with `Document`. Null means the id is not a document's: gone, or a folder's. Deleting a folder's id would delete the folder and everything in it, so nothing is written and `DocumentGoneError` is thrown;
  2. moves it to the trash, unless it is there already: the API deletes only from the trash (any other item counts 0, with no error);
  3. sends `DeleteFilesRecursively`, whose count is not trusted: right after a move to the trash, deleting may miss the item or count wrong;
  4. **reads back** with `Document` until it answers null, after 1 s, 2 s, then 4 s. Still there, it sends `DeleteFilesRecursively` once more and reads back the same way. Still there after that → `WebApi.NetworkError` (retryable): the deletion is not confirmed, and the document is at worst still in the trash, never half-deleted.

Logs carry the document's and folder's ids only, never a name ([SH-6](../requirements/functional-requirements.md#sh-6)). In the tests, `webCloudStub` answers the three operations as the recorded API does (no parent check, delete only from the trash, a folder deleted with its contents), and its `lagging` option makes the next delete miss the item (`'delete'`) or leave it readable once (`'read'`).

### Logs

Every log of the web API has the context `{ area: 'cloud' }`, and holds operation names, statuses, codes, counts, ids, sizes, formats, hosts and durations only: never a cookie, a signed address, an upload token, an e-mail address, a folder or document name, a variable or a body ([SE-5](../requirements/non-functional-requirements.md#se-5)).

```
info   graphql User: 200 in 182 ms
info   listed 12 folders in 1 request
warn   2 folders named the same at /; using c044…
info   created folder c044… inside b7d2…
warn   create folder inside c044…: the folder is no longer in the cloud
info   upload into c044…: 48213 bytes (pdf)
info   storage PUT storage.googleapis.com: 200 in 2412 ms
info   uploaded document 9f1c… into c044…
warn   upload into c044…: the file is 212000000 bytes; the cloud accepts up to 209715200
warn   storage PUT storage.googleapis.com: HTTP 403
info   document 9f1c…: not in the cloud
info   found 35 of 37 documents (2 not in the cloud) in 2 requests
info   signed out; renewing the web session
info   web session renewed in 640 ms
warn   web session cannot be renewed: the user must sign in again
info   renamed document 9f1c…
info   moved document 9f1c… into c044…
info   moved document 9f1c… to the trash
info   deleted document 9f1c… (confirmed after 2 reads)
warn   document 9f1c…: not in the cloud
warn   move document 9f1c… into c044…: the folder is no longer in the cloud
warn   delete document 9f1c…: still there after 2 attempts
info   connectivity: ok (3 reads in 412 ms)
warn   connectivity: signed in to another account
error  graphql User: unexpected answer (no data, no errors)
```

### The contract suite

`web_api.test.js` runs `behavesLikeAnApi(WebApi)`. WebApi implements every member `BaseApi` declares, so nothing is `pending`: the last of them were `Folder#upload` ([#57](https://github.com/AlbertoHdezCerezo/yoleo/issues/57)) and the four `Document` actions ([#59](https://github.com/AlbertoHdezCerezo/yoleo/issues/59)).

The tests answer `fetch` with `webCloudStub` (`test/support/remarkable_cloud/`), a stand-in for the web API with a small library seeded per test (`{ id, type, name, parentId }` items). It answers each operation in the recorded shape (its own spec compares every answer with `operations.json`), with the web API's lack of checks (a `CreateFolder` under a missing parent succeeds), so the tests prove YoLeo checks first. `cloud.requests` holds what was sent and `cloud.library` the library after the test. It also stands in for storage: a PUT to an address it handed out is answered as Google Cloud Storage does (403 for another content type or size, or an address used before), and `answeringStorageWith(cloud, answer)` answers it otherwise (an error, a late answer, no answer). Each ticket adds the operations it uses.

## FakeApi

`FakeApi` ([#139](https://github.com/AlbertoHdezCerezo/yoleo/issues/139)) is an in-memory reMarkable cloud for tests, written as one more API next to `WebApi`. The business logic (the downloads, the send stage, the Account manager) is tested against it through what `BaseApi` declares, never against the real cloud: tests against the real cloud use the test account only and run on demand. It lives in `test/support/remarkable_cloud/fake_api.js`, never in the extension.

```js
const cloud = new FakeCloud({ folders: ['/YoLeo'] })                  // made-up data only (SE-5)
const connect = (options) => FakeApi.connect({ ...options, cloud })   // what the code under test gets, as WebApi.connect
const account = await connect({ logger })

const folder = await account.fileSystem.findFolderByPath('/YoLeo')
await folder.upload(blob, { name: 'Dune', onProgress })              // onProgress: 0.5, then 1
cloud.documents   // [{ id, name: 'Dune', folderId: folder.id, file: blob }]
cloud.folders     // [{ id, name: 'YoLeo', parentId: null }]
```

`FakeCloud` holds the state, plain and in memory, for the test to look into: `folders` (given as paths, created level by level) and `documents`, with ids the cloud makes; the account's `accountId` and `email` (`reader@example.com` unless given); and `maxFileSize` (100 MiB unless given), over which `upload` throws `FakeApi.FileTooLargeError`. As with `WebApi`, `createFolder` and `upload` refuse an empty name, and `upload` a file over the limit, before the cloud is reached.

**Failing a call.** The fake fails exactly when told to:

- `cloud.failNext(member, error)`: the next call of that member (`'Account#checkConnectivity'`, `'FileSystem#listFolders'`, `'Folder#createFolder'`, `'Folder#upload'`, or `'FakeApi.connect'`) throws `error` instead of answering, once. Several are queued and come out in order. `findFolderByPath` fails with `'FileSystem#listFolders'`, which it reads;
- `cloud.goOffline()`: every call throws `FakeApi.NetworkError`, until `goOnline()`;
- `cloud.signOut()`: every call, and `connect`, throws `FakeApi.AccessLostError` with reason `'signed-out'`, until `signIn()`.

Offline wins over signed out, as a cloud out of reach cannot say it is signed out, and both leave queued failures for later.

**Only what is used.** It implements what the business logic calls: `Account#checkConnectivity`, `FileSystem#topLevelFolder` and `#listFolders` (and so `findFolderByPath`), `Folder#createFolder` and `#upload`. The rest (`FileSystem#findDocumentById`, `#findDocumentsByIds`, and the four `Document` actions) is listed as `pending` in its `behavesLikeAnApi` call, in `fake_api.test.js`, until a ticket needs it and removes it from the list. Holding it to the contract suite keeps it from drifting from the interface `WebApi` implements.

## EventsApi

`events_api/` tells YoLeo, while it listens, that something changed in the user's library, and which items the cloud says changed ([#104](https://github.com/AlbertoHdezCerezo/yoleo/issues/104), [DM-11](../requirements/functional-requirements.md#dm-11), [UC32](../requirements/use-cases.md#uc32)). How the stream behaves is in [`PROTOCOL.md`](../../src/lib/remarkable_cloud/PROTOCOL.md), "Events".

```
events_api/
  events_api.js           EventsApi: the namespace, listen
  errors.js               EventsApi's errors, and eventsApiErrorFrom
  listener.js             EventsListener: subscribe, listen, catch up, retry, close
  event_stream.js         EventStream: one open stream, read one event at a time
  event_stream_parser.js  EventStreamParser: server-sent events text → StreamEvents
  stream_event.js         StreamEvent: one event, its type and data, and its kind
  library_change.js       LibraryChange
```

```js
const listener = await EventsApi.listen({
  logger,
  onChange: (change) => …,   // a LibraryChange: generation, changedIds, deletedIds, complete
  onError: (error) => …      // EventsApi.AccessLostError or ProtocolError: listening has stopped
})
await listener.close()       // nothing is sent or called after it
```

**Outside `BaseApi`.** Only the web API has a live channel, so `EventsApi` is a namespace of its own next to `WebApi`, not part of the interface. It reuses WebApi's `HttpClient`, `Session` and `GraphqlClient`, which the listener builds as `WebApi.connect` does.

**A change is a hint.** The cloud merges changes close together into one event, or sends none for some; each stream address works once; the stream can end at any time. So a `LibraryChange` says "check again, probably these items": `changedIds` (created, renamed, moved, trashed) and `deletedIds` (deleted for good, a folder with everything in it), with `complete: true`. When YoLeo may have missed changes, it reports `complete: false` with no ids, and the caller checks everything it holds. What a caller does with a change is not the library's business: the Documents manager re-reads its own documents by id ([#60](https://github.com/AlbertoHdezCerezo/yoleo/issues/60)). The ids are never used to read anything else ([SH-6](../requirements/functional-requirements.md#sh-6)). `toJSON()` makes it plain data for messages between extension pages.

**Listening.** Each subscription opens an `EventStream` (`EventStream.open`, steps 1 and 2), catches up (3), then listens to the stream's events one at a time (`listenToNextEvent`, 4) for as long as `isOpen`:

1. asks for a **new** address (`GET app.remarkable.com/api/events/url`, through the `HttpClient`, with the web login). A 401 means signed out: the `Session` renews once and the address is asked for again; still 401 → `AccessLostError`, `reason: 'signed-out'`. An address on any host but `web.eu.tectonic.remarkable.com` (the one the manifest grants, [SE-6](../requirements/non-functional-requirements.md#se-6)) is a `ProtocolError` before connecting, so a new region is added on purpose;
2. opens the stream: **the one request outside the `HttpClient`**, which always sends the cookie and gives up after 30 s. `EventStream` calls `fetch` itself, with `credentials: 'omit'` (the address alone is the key) and no timeout, only `close()`'s abort. The address goes from the answer straight into this request and is never kept;
3. reads the library's generation (`LibraryGeneration`, in WebApi's `Operations` registry). The first time, listening starts from it. After a reconnection, if it grew past the generation seen last, `onChange` gets a change with `complete: false`. It is read once the stream is open, so a change in between comes as an event rather than being lost;
4. reads the stream with `EventStreamParser` (text in chunks that end anywhere → `StreamEvent`s): a `libUpdateV2` (`isLibraryUpdate`) becomes a `LibraryChange` (`toLibraryChange()`); `libUpdate` (the same change as a bare number) and `timeout` (keep-alive) are ignored; an unknown event is logged and ignored; a `libUpdateV2` it cannot read is a `ProtocolError` ([SH-8](../requirements/functional-requirements.md#sh-8)).

**Reconnecting.** When a stream ends or breaks off, the listener subscribes again after 1 s. A failed attempt (no answer, a timeout, HTTP 5xx, a stream answering 403) is tried again after 1 s, 2 s, 4 s… up to 60 s. A stream that ends within 10 s of opening counts as a failed attempt too, so a stream that keeps ending at once is not opened again every second (each subscription is three requests); the waits go back to 1 s after a stream that lasted. Network failures are logged and never reach `onError`; only what retrying cannot fix (`AccessLostError`, `ProtocolError`) does, once, and listening stops. The generation seen last stays inside the listener (sync state is private to each API).

**Closing.** The listener sends every request, through the `HttpClient` too, with a signal that `close()` aborts, so the stream, a request and a wait under way all stop, and neither callback is called after it.

**Errors.** `EventsApi.NetworkError`, `AccessLostError` and `ProtocolError` extend `BaseApi`'s kinds, like WebApi's, so a log or a caller can tell where a failure came from. What the shared web clients throw is turned into the `EventsApi` error of the same kind by `eventsApiErrorFrom`, with the original as `cause` (any other cloud error, such as a `CloudRejectedError` from `LibraryGeneration`, becomes a `ProtocolError`), before it reaches `onError` or a log. No `WebApi` error leaves `EventsApi`.

**Secrets ([SE-5](../requirements/non-functional-requirements.md#se-5)).** The stream address is never logged, stored, returned or put in an error: messages name the host only. Logs carry counts and generations, never an id list or a name:

```
info   events: listening from generation 1796373422233542
info   events: change at generation 1796373854705809 (1 changed, 0 deleted)
warn   events: stream ended after 312 s; reconnecting in 1 s
warn   events: could not connect (GET events address: HTTP 503); trying again in 2 s
info   events: reconnected; generation grew while not listening (complete: false)
error  events: libUpdateV2: unreadable event (latestGeneration is not a whole number); stopped
```

**Where it runs.** The library listens only while the page that called `listen` lives. Which extension context keeps it running is decided by the ticket that wires it into the app.

**Tests.** `webCloudStub` answers `LibraryGeneration` from a generation the test sets (`cloud.generation`), hands out a new stream address on each request (a used or unknown one answers 403, as recorded), and serves streams the test writes to (`await cloud.openedStream(0)`, then `write`, `end`, `breakOff`). The listener's waits run on Jest's fake timers.

## Conventions

- `fromRawText` / `fromRawJson` build an object from what the cloud sends. In the web API, only nodes read JSON, with `fromGraphql` (`FolderNode.fromGraphql`); the domain classes build from a node with `fromNode` (`WebApi.Folder.fromNode`).
- `with<Field>` returns a copy with one field changed (as `Log#withRegisteredAt` does in `src/lib/logging/`).
- `find…By…` returns the thing, or `null` when there is none; an action on something that is gone throws (`DocumentGoneError`).
- `toLog()` returns what may be logged about an object: ids, counts and status codes, never a secret (SE-5).
- Tests mirror classes one to one, at the same path under `test/lib/` (`base_api/document.js` → `test/lib/remarkable_cloud/base_api/document.test.js`).
