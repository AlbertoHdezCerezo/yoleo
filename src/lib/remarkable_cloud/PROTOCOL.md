# The reMarkable cloud, as YoLeo sees it

reMarkable publishes no API for its cloud. Everything below was learned by **watching the traffic of reMarkable's own clients** on 2026-12-03 (CP-2): nothing was decompiled, and no open client's code was translated. It can change without notice (MA-5); "Observing the cloud" at the end shows how to check it again in minutes.

Sources, from most to least trusted:

- **reMarkable's web app** (`app.remarkable.com`) in Chrome: every action of the web API below, and the live events.
- **reMarkable's desktop app** 3.29.0: only its sign-in page. Its own cloud connections refuse a proxy certificate (see "Observing the cloud"), so nothing after sign-in could be seen.
- **reMarkable's "Read on reMarkable" Chrome extension**: one request, the simple upload.
- **`remarkable-mcp`**, an open client: the sync protocol's reads and writes. Facts that come only from it are marked *(open client)*.

There are two ways into a reMarkable library, and YoLeo has a library for each, with the same interface:

| | **Web API** (used first) | **Internal API** (fallback) |
|---|---|---|
| What it is | The API behind reMarkable's web app | The sync protocol the tablet and desktop apps speak |
| Signed in by | The user's web login (a cookie the browser keeps) | Pairing with a code, then a device token YoLeo stores |
| Who writes the cloud files | reMarkable's backend | YoLeo itself (indexes, hashes, generation) |
| Stability | Private to one website: can change with any web-app release | Pinned by every tablet in the field: changes slowly |
| Live changes | Yes (server-sent events) | Unknown |
| YoLeo library | `WebApi` (+ `EventsApi`) | `InternalApi` |

Concepts both share (items, ids, the trash, the generation, the size limit) live in `Common`.

**In the code:** — (filled in by later tickets)

---

## Test account

**There is no separate test account.** An account without a paper tablet cannot pair a desktop app or a browser client: `my.remarkable.com/device/desktop/connect` and `…/device/browser/connect` answer "Can't identify reMarkable account" and ask for the e-mail address of a paper tablet, and the desktop app refuses to sign in with it. The only code such an account gets is the one for pairing a tablet, and using it for anything else would sidestep reMarkable's own rule, so YoLeo does not.

So real-cloud tests run on the owner's account, on demand only, with these safeguards: an account fingerprint check, a backup first, writes only inside `/YoLeo-test`, and only on items the run created (SH-6, SH-7, MA-3).

---

## Common concepts

**Items.** A library is a tree of **items**: folders and documents. Every item has a UUID (`853d8ae4-c016-434f-a63a-eefc25ab40bd`) that never changes, a visible name, and a parent. The top level and the trash are not items but special parents: the web API calls them `"root"` and `"trash"`; in the sync protocol the root is the empty string `""`.

**Generation.** The whole library has one counter, the **generation**, that grows with every change, from any client. It looks like a Unix time in microseconds (`1796296310992930` is 11:11:50 UTC on 2026-12-03). Both the events and the sync protocol report it, so "has anything changed since I last looked?" is a comparison of two numbers.

**Documents.** YoLeo sends PDF (`application/pdf`) and EPUB (`application/epub+zip`) files. reMarkable keeps the file unchanged, byte for byte, and adds its own small files around it (see "Document files").

**Size limit.** The cloud accepts files of up to **209,715,200 bytes (200 MiB)**, the same for PDF and EPUB. One byte more is refused with a clear error. This is `CLOUD_FILE_SIZE_LIMIT` (PE-3, DL-18). Measured on the web API; the sync path's limit is open.

**In the code:** — (filled in by later tickets)

---

## Web API (used first)

### Hosts

| Host | What for |
|---|---|
| `app.remarkable.com` | The GraphQL API (`/api/graphql`), the events address (`/api/events/url`), sign-in and its silent renewal (`/api/auth/…`) |
| `auth.remarkable.com` | reMarkable's login (Auth0). Only reached by following redirects during renewal |
| `storage.googleapis.com` | Where the file itself is sent during an upload (a signed address the API hands out) |
| `web.eu.tectonic.remarkable.com` | The live event stream. Its address comes from the API: read it from there, do not hard-code the region |

`my.remarkable.com` is not called: YoLeo only opens it in a tab when the user has to sign in (SE-6).

### Signing in

The web app is signed in with a **cookie**: after the user signs in at my.remarkable.com, the browser keeps `appSession.0` and `appSession.1` for `app.remarkable.com` (HttpOnly, Secure, SameSite=Lax). Every API call just carries them. There is no token in a header and no anti-forgery token.

**An extension can use that login without ever seeing it.** A request from YoLeo's background script or popup with `fetch(url, { credentials: 'include' })` gets the cookies attached by the browser, because the extension has `host_permissions` for `app.remarkable.com`. Checked on 2026-12-03 with a throwaway extension in **Chrome and Firefox**, from the popup and from the background script: the server answered with the signed-in user, did not mind the `Origin: chrome-extension://…`, and accepted a query of our own, not only the web app's exact text. YoLeo never reads, stores or logs the cookie (SE-5); the extension cannot even read it (HttpOnly). In Firefox the user must grant the host permissions (MV3 makes them optional).

**Lifetimes.**

| Cookie | Site | Lasts | Renewed by |
|---|---|---|---|
| `appSession.0/.1` | app.remarkable.com | **1 hour** from sign-in | Only by `/api/auth/callback`. API calls never renew it |
| `auth0` | auth.remarkable.com | **3 days** | Every pass through `/authorize` (so: 3 days after the last use) |

**Silent renewal.** When the hour is over, the API answers as if nobody is signed in. To renew, request `https://app.remarkable.com/api/auth/login?returnTo=%2F` with `credentials: 'include'` and let the browser follow the redirects:

```
GET  app.remarkable.com/api/auth/login      302
GET  auth.remarkable.com/authorize          302   (the 3-day auth0 cookie is sent)
GET  app.remarkable.com/api/auth/callback   302   (sets a new appSession, valid 1 hour)
GET  app.remarkable.com/                    200
```

Where the redirects end tells YoLeo what happened:

- at `https://app.remarkable.com/`: renewed; carry on;
- at `https://auth.remarkable.com/u/login/identifier`: the 3-day login is over or the user signed out; YoLeo asks the user to sign in at my.remarkable.com.

Checked in Chrome and Firefox with the session cookies deleted by hand, and after a full sign-out. The extension needs `host_permissions` for `auth.remarkable.com` too.

**Signed out.** Every GraphQL answer is **HTTP 200**. `User` answers `data.user = null` with no error; `Folders` answers `data: null` with an error `UNAUTHENTICATED`; **`Document` answers `data: { document: null }` and the `UNAUTHENTICATED` error together**, so the error must win over the data, or a signed-out read would look like a document that is gone (DM-10); a write answers an error `UNAUTHENTICATED`; `/api/events/url` answers **401**. So YoLeo must look inside the answer, not only at the status.

**Signing out** (the web app's own): `POST app.remarkable.com/api/auth/logout`, which redirects to `auth.remarkable.com/v2/logout`. YoLeo has no reason to call it.

**In the code:** `WebApi.connect` and `WebApi.Account` (`web_api/`), `HttpClient` (`web_api/http/client.js`), `GraphqlClient` (`web_api/graphql/`) and `Session` (`web_api/session.js`); see ["WebApi" in the library's design](../../../docs/design/remarkable-cloud.md#webapi).

### Requests

`POST https://app.remarkable.com/api/graphql`, `content-type: application/json`, the body a **JSON array** of operations, each `{ operationName, variables, query }`. The answer is a JSON array in the same order, each `{ data }` or `{ errors }`. The operations the web app sends, and what the server answers and the errors it gives, are recorded in [`test/fixtures/remarkable_cloud/golden/web_api/operations.json`](../../../test/fixtures/remarkable_cloud/golden/web_api/operations.json). It is the evidence of what the server answers, no longer the source of YoLeo's query texts: YoLeo generates its own from the fields it reads, asking only for fields seen in a recorded answer.

### Reading

Recorded on 2026-12-04 on test items; the exact texts and answers are in `operations.json`.

| What | Operation | Answer |
|---|---|---|
| Who is signed in | `User` | The signed-in user, or `null`. Fields include `connection` and `subscription`, probably the Connect status (values not recorded) |
| Every folder | `Folders` = `folders(limit, offset) { nodes { id name parentId hash count updatedAt } pageInfo { hasNext count offset } }` | **Folders only**, paginated, trashed ones included (`parentId: "trash"`). Not sent by the web app: found by probing. No `filter` argument |
| One folder | `FolderDetails` = `folder(id) { id name hash parent { id name } parents { id name } }` | `parents` is the path from the top, outermost first, without the folder itself. `null` for an unknown id or a document's id. **A trashed folder is still answered, with `parent: null` and `parents: []`, exactly like a top-level folder**, so it cannot tell the trash from the top level |
| A folder's items | `FolderItems` = `folder(id).items(filter, sort, limit, offset)` | Folders **and documents**, names included (seen, not copied into `operations.json`) |
| One document | `Document` = `document(id) { id name type hash parentId }` | `type` is `PDF` (also seen `NOTEBOOK`). `null` for an unknown id, a malformed id **or a folder's id**, with HTTP 200 and no error |
| Recent documents | `GetRecentDocuments` | The most recently used documents (seen by name only) |
| The library's generation | `LibraryGeneration` = `files(limit: 1) { generation }` | One number for the whole library, the same the events report as `latestGeneration` (`1796373422233542`, 16 digits: an exact whole number in JavaScript). Asked for with no item field, so no item is answered (SH-6). Signed out: `data: null` with `UNAUTHENTICATED` |

- **The top level:** in every read, an item at the top level has `parentId: null`, folders and documents alike. Only writes name it `"root"` (`CreateFolder`, `CompleteUpload`, `MoveFiles`), and `CreateFolder`'s answer echoes `"root"`. `folder(id: "root")` answers a folder named `Root`.
- **The trash:** an item in the trash has `parentId: "trash"`. A folder inside a trashed folder keeps its own parent, so a folder is in the trash when it or one of its ancestors has `parentId: "trash"`. `folder(id: "trash")` is `null`.
- **Read after write:** a new item can take about a second to be readable (a document read right after `CompleteUpload` was `null`, and there a second later). `Folders` trails much more: on 7 Dec 2026 a folder just created was missing from it for a minute or more, and for minutes on end when no client listened to the account's events, so YoLeo counts the folders it created as listed until `Folders` shows them.
- **Several documents in one request:** several `Document` operations in one JSON array are answered in the same order, and one that is not in the cloud is `null` without failing the others. GraphQL aliases (`a: document(id: …) b: document(id: …)`) work too; YoLeo uses the array.
- Introspection is disabled. An unknown field answers "Cannot query field …".
- **Signed out** (recorded 2026-12-04 without the cookie): `Folders` answers `data: null` with `UNAUTHENTICATED`; `Document` answers `data: { document: null }` **with** `UNAUTHENTICATED`. YoLeo reads the error first, so it renews the session instead of taking the document for gone.

**In the code:** `WebApi.FileSystem` (`listFolders` with `Folders`, `findDocumentById` with `Document`, and `findDocumentsByIds` with `Document` sent once per id, up to 25 in one request, through `GraphqlClient#runEach`) and `WebApi.Folder` (`createFolder`), with each operation declared as a class in `web_api/graphql/operations/`, which is the `Operations` registry; see ["File system" in the library's design](../../../docs/design/remarkable-cloud.md#file-system). YoLeo lists folders only with `Folders`, so it never receives a document while listing (SH-6), and never sends `FolderItems` or `GetRecentDocuments`. `LibraryGeneration` is read by `EventsApi` (see "Events").

### Writing

| Action | Operation | Input | Answer |
|---|---|---|---|
| Create a folder | `CreateFolder` | `{ name, parentId }` (`"root"` for the top level) | `{ id, name, parentId, updatedAt, pinned }` |
| Rename | `RenameFile` = `updateFiles(ids, input: { name })` | one or more ids | per item `{ id, name, hash }` |
| Move | `MoveFiles` = `updateFiles(ids, input: { parent })` | ids, new parent id | per item `{ id, parentId }` |
| Move to the trash | the same `MoveFiles` | new parent `"trash"` | |
| Delete for good | `DeleteFilesRecursively(ids)` | ids (from the trash) | the number of items deleted; a folder takes its contents with it |

The same operations serve folders and documents. The `hash` a rename returns is the item's index hash in the sync protocol.

**What the API does not check.** `CreateFolder` accepts a parent that does not exist, and creates the folder there, where the user never sees it (recorded 2026-12-04). So YoLeo checks a folder is still listed, outside the trash, before creating a folder inside it. An empty name answers a generic `INTERNAL_SERVER_ERROR`, so YoLeo refuses it before sending.

The same goes for the other writes (recorded 2026-12-04):

- `MoveFiles` accepts a parent that does not exist, or a document's id, and the item then disappears from the user's sight.
- Renaming to an empty name answers HTTP 500, `SERVER_ERROR`.
- Renaming or moving an id the cloud does not know answers `NOT_FOUND`, "Files not found: <id>".
- `DeleteFilesRecursively` deletes only items in the trash: any other id, or an unknown one, counts 0, with no error. A folder's id deletes the folder and everything in it.
- Deleting takes effect late. Right after a move to the trash, `DeleteFilesRecursively` may miss the item, or answer a count that does not match; the item disappeared a few seconds later in one case, and stayed until a second call in another.
- `updateFiles` answers the items in its own order, not the order of `ids`.

**In the code:** `WebApi.Document` (`rename`, `moveTo`, `trash`, `delete`) with `RenameFile`, `MoveFiles` and `DeleteFilesRecursively`. `rename` refuses a blank name and `moveTo` checks the folder is still listed, before sending; `delete` reads the document first, trashes it, deletes it, and reads back until it is gone; see ["Document actions" in the library's design](../../../docs/design/remarkable-cloud.md#document-actions).

**Uploading** a PDF or EPUB takes three steps, and YoLeo never builds a cloud file itself:

1. `GenerateUploadUrl({ contentType, contentLength })` returns `{ uploadUrl, gcsPath, uploadToken }`. `uploadUrl` is a Google Cloud Storage address, signed for that exact `content-type` and `content-length` and valid for **300 seconds**. The size limit is checked here.
2. `PUT` the file to `uploadUrl` with the same `content-type` and `content-length`. This goes to `storage.googleapis.com`, not to reMarkable.
3. `CompleteUpload({ gcsPath, uploadToken, fileName, contentType, parentId })` returns the new document's id. The visible name is `fileName` without its extension.

reMarkable's backend then writes the whole document: index, `.metadata`, `.content`, `.pagedata` and the file (see "Document files").

`uploadToken` and the signed address are secrets (SE-5).

What the API does not check here either (recorded 2026-12-04): `GenerateUploadUrl` accepts any content type, `text/plain` included, and `CompleteUpload` a parent that does not exist. A new document is readable about a second after `CompleteUpload` answers.

**In the code:** `WebApi.Folder#upload` checks the file (PDF or EPUB, not empty, its first bytes, at most 200 MiB) and the folder first, then runs the three steps; the PUT goes through the `HttpClient` without the web session; see ["Uploading" in the library's design](../../../docs/design/remarkable-cloud.md#uploading).

### Errors

| Situation | HTTP | Answer |
|---|---|---|
| File over 200 MiB (`GenerateUploadUrl`) | 400 | `errors[0].extensions.code = "VALIDATION_ERROR"`, message "File size N exceeds maximum allowed size of 209715200 bytes (200MB)" |
| Size of about 2 GiB or more | 500 | `INTERNAL_SERVER_ERROR`, "Please try again by refreshing the page or contacting support." YoLeo checks the size first, so the user never sees this |
| Write while signed out | 200 | `UNAUTHENTICATED`, "Access denied! You need to be authenticated to perform this action!" |
| `User` while signed out | 200 | `data.user = null`, no error |
| `Folders` while signed out | 200 | `data: null`, `UNAUTHENTICATED` |
| `Document` while signed out | 200 | `data: { document: null }` **and** `UNAUTHENTICATED` |
| Events address while signed out | 401 | |

A server error other than the one above was not seen.

**In the code:** — (filled in by later tickets)

---

## Events (EventsApi, Web API only)

YoLeo listens while it is open (UC32, DM-11), and treats every event as a **hint**; the generation stays the reliable check (the design's ADR-09).

1. `GET https://app.remarkable.com/api/events/url` with the web login answers `{ "sseUrl": "https://web.eu.tectonic.remarkable.com/doc/v2/events/<64 hex characters>" }`. Signed out, it answers **401**. The address itself is the key: whoever holds it can listen, so it is a secret (SE-5).
2. The address serves **server-sent events** (`content-type: text/event-stream`, `cache-control: no-cache`). Its CORS headers allow only `https://app.remarkable.com`, with credentials; an extension with `host_permissions` for `web.eu.tectonic.remarkable.com` is not bound by them.
3. **The stream works without the cookie** (recorded 4 Dec 2026 with `credentials: 'omit'`): the address alone is the key.
4. **Each address works once:** connecting again with the same address answers `403 {"message":"Forbidden"}`. Ask for a new address for every connection.

Every change in the library, **from any client** (the web app, an open client writing with the sync protocol), produces two events with the new generation:

```
event: libUpdate
data: 1796297747801378

event: libUpdateV2
data: {"latestGeneration":1796297747801378,"entriesChanged":["3de9691b-d1cf-429e-9aa2-7b0d7108c84f"]}
```

| Change | `libUpdateV2` |
|---|---|
| Create a folder, upload, rename, move | `entriesChanged: [the item]` |
| Move to the trash | `entriesChanged: [the item]` (its contents are not listed) |
| Delete for good | `entriesDeleted: [the item and everything inside it]` |

An event arrives about 1 to 1.5 s after the write. **Not every change gets its own event** (recorded 4 Dec 2026): four changes 2 s apart gave only two event pairs, and two later changes were never reported in that stream. So an event says "check again, probably these items", and a missed one is caught by comparing the library's generation (`LibraryGeneration`, see "Reading") with the one seen last.

Keep-alive: `event: timeout` with empty data. In 100 s of listening on 4 Dec there was neither a keep-alive nor an end of stream; the web app opened the stream again many times during the session, so it can end at any time. A sample stream is in [`golden/events/library_events.txt`](../../../test/fixtures/remarkable_cloud/golden/events/library_events.txt). Not tested: reading the stream from the extension's background script (the recording read it from a page, with `fetch` and a stream reader).

The desktop app's own live channel could not be observed (it refuses a proxy), so how the Internal API announces changes is unknown.

**In the code:** `EventsApi.listen` and `EventsListener` (`events_api/`), which opens each stream with `EventStream` and reads its `StreamEvent`s into `LibraryChange`s; see ["EventsApi" in the library's design](../../../docs/design/remarkable-cloud.md#eventsapi).

---

## Internal API (sync protocol, fallback)

### Hosts

| Host | What for |
|---|---|
| `webapp-prod.cloud.remarkable.engineering` | The session token *(open client)* |
| `internal.cloud.remarkable.com` | The root and every file *(open client; the desktop app connects here too)* |
| `web.eu.tectonic.remarkable.com` | Devices (pairing), the simple upload |

### How an account is stored

Everything is a **blob** named by its SHA-256 hash. The **root** names the **root index**; the root index lists every item and the hash of its **item index**; an item index lists the item's **files** and their hashes. Changing one file therefore means: new file blob, new item index, new root index, new root.

```
root {hash, generation}
 └─ root index            (one line per item)
     └─ item index        (one line per file)
         └─ <id>.metadata, <id>.content, <id>.pagedata, <id>.pdf …
```

### Pairing

Only the desktop app's sign-in page could be observed. It opens `my.remarkable.com/pair/app`, signs in at `auth.remarkable.com` (Auth0, `POST /oauth/token` gives the page a short user token), reads `GET web.eu.tectonic.remarkable.com/devices/v1?includeDeleted` and `/profile/v1`, and registers the app with `POST web.eu.tectonic.remarkable.com/devices/v1`, which answers 8 bytes: most likely the one-time code the app then trades for its device token. That trade happens in the app's own pinned connection and could not be seen. The device list carries `DeviceID`, `DeviceDesc` (`desktop-macos`, `browser-chrome`, `mobile-ios`, `remarkable`, …), `Modified` and `DeletedAt`.

What a malformed, expired or used code returns, and the exact registration call with a code: open.

### Session

*(open client)* `POST https://webapp-prod.cloud.remarkable.engineering/token/json/2/user/new` with `Authorization: Bearer <device token>` and an empty body answers the **session token** as plain text, a JWT.

- The device token has **no expiry** (`exp` absent). Claims: `auth0-userid`, `device-desc`, `device-id`, `iat`, `iss`, `jti`, `nbf`, `sub`.
- The session token lasts **3 hours** (`exp − iat = 10800`). Claims: `auth0-profile`, `beta`, `device-desc`, `device-id`, `exp`, `iat`, `iss`, `jti`, `level`, `nbf`, `scopes`, `sub`, `tectonic`. `level: "connect"` is the Connect status; `scopes` lists what the token may do (`sync:tortoise`, …); `tectonic` probably names the region; `auth0-profile` holds the account's profile. So the account id (`sub`) and the Connect status are in the claims, with no extra call; the e-mail most likely is too (inside `auth0-profile`, not checked). Either way the token is personal and must never be logged (SE-5).
- Every answer carries `rm-token-ttl-hint` (seconds) and rate-limit headers (`x-ratelimit-limit: 120`).

### Reading

- `GET https://internal.cloud.remarkable.com/sync/v4/root` answers `{ "hash", "generation", "schemaVersion": 4 }`.
- `GET https://internal.cloud.remarkable.com/sync/v3/files/<hash>` with the header `rm-filename: <name>` (`root.docSchema`, `<id>.docSchema`, `<id>.metadata`, …) answers the blob. Answers carry `x-goog-hash`.

### Writing safely

*(open client)* For each new blob, `PUT /sync/v3/files/<hash>` with the blob as body and the headers `rm-filename`, `content-type` and `x-goog-hash: crc32c=<base64>`, where the value is the CRC32C of the body, big-endian, base64. Then:

```
PUT /sync/v3/root
{"broadcast": true, "hash": "<new root index hash>", "generation": <the generation read before>}
→ 200 {"hash": "<same>", "generation": <the new generation>}
```

This is a compare-and-swap: the generation sent is the one the client started from. What the cloud answers when someone else wrote in between (a conflict) was not observed: open. Note the write is under `/sync/v3/root`, the read under `/sync/v4/root`.

### Schema 4

Every index starts with a line `4`, then an info line, then one line per entry. Each entry line is `<hash>:0:<name>:<count>:<size>`. The second field was always `0`.

**Root index:**

```
4
0:.:3:4821
c0acd5dfdd9834e553e2b9aedf90938d718aaba93047da41e4d9a3e9ba19a1a2:0:853d8ae4-c016-434f-a63a-eefc25ab40bd:2:341
…
```

- Info line: `0:.:<number of items>:<sum of the items' sizes>`.
- One line per item: its item index hash, its id, its number of files, the sum of its files' sizes.
- Sorted by id. Checked on a real root of 412 items.

**Item index** (a PDF document):

```
4
0:aab7d732-b19d-4f10-8370-4c3f29a5e91b:4:1993
<hash>:0:aab7d732-b19d-4f10-8370-4c3f29a5e91b.content:0:1100
<hash>:0:aab7d732-b19d-4f10-8370-4c3f29a5e91b.metadata:0:298
<hash>:0:aab7d732-b19d-4f10-8370-4c3f29a5e91b.pagedata:0:6
<hash>:0:aab7d732-b19d-4f10-8370-4c3f29a5e91b.pdf:0:589
```

- Info line: `0:<item id>:<number of files>:<sum of the files' sizes>`.
- One line per file: its hash, its name, `0`, its size. Sorted by file name.
- Every index ends with a newline.

**Hashes.** A file's hash is the SHA-256 of its bytes. A schema 4 index's hash is the SHA-256 of its text. A schema 3 index (an open client still writes them, see below) is hashed differently: SHA-256 of the item's file hashes, as bytes, joined in order. The root's hash is the SHA-256 of the root index text. All checked against the cloud.

**Schema 3 inside a schema 4 root.** The open client rewrote a folder's index as schema 3 (`3` and the file lines, no info line) and the cloud accepted it in a schema 4 root. YoLeo always writes schema 4.

The golden files are in [`test/fixtures/remarkable_cloud/golden/internal_api/`](../../../test/fixtures/remarkable_cloud/golden/internal_api/).

### Document files

What reMarkable's backend writes for a document sent through the web app:

| File | PDF | EPUB |
|---|---|---|
| `<id>.metadata` | yes | yes |
| `<id>.content` | yes | yes |
| `<id>.pagedata` | `Blank\n` | `Blank\n` |
| the file | `<id>.pdf` | `<id>.epub` |

`.metadata`, compact JSON, no trailing newline:

```json
{"deleted":false,"lastModified":"1796297115850","createdTime":"1796297115850","lastOpened":"","lastOpenedPage":0,"metadatamodified":false,"modified":false,"parent":"853d8ae4-c016-434f-a63a-eefc25ab40bd","pinned":false,"synced":false,"type":"DocumentType","version":0,"visibleName":"YoLeo test PDF"}
```

Times are milliseconds as strings; `parent` is the folder's id, `""` at the top level; `type` is `DocumentType` or `CollectionType` (a folder).

`.content` holds `fileType` (`"pdf"`/`"epub"`), `formatVersion` (2 for the PDF, 1 for the EPUB), `pageCount` and `originalPageCount` (1 and 0 here), `orientation: "portrait"`, `coverPageNumber: -1`, `extraMetadata` with the default pen settings, and for the PDF a `cPages` object with one entry per page (page ids are new UUIDs). Full files in the golden folder.

**Trash and deletion.** Moving to the trash changes the item's parent to the trash (`"trash"` in the web API; assumed the same in `.metadata`, not seen there). Deleting removes the item's line from the root index: checked, the deleted items were gone from the root afterwards.

### Folders (ADR-10)

A folder made by the web app has **exactly two files**, `.metadata` (`type: CollectionType`) and `.content` (`{\n}\n`). **But "an item with 2 files is a folder" does not hold for a real library:** in a real root of 412 items, **no item had 2 files**, and 50 had exactly **1**. Those are most likely folders made by the tablet or desktop app with only a `.metadata`. Not verified, because that would have meant reading the owner's own items. A rule that would work without reading names: an item whose index holds only `.metadata` and `.content` (no document file, no pages) is a folder. That needs each item's index, not only the root: open.

### Simple upload

reMarkable's "Read on reMarkable" extension sends a page with one call:

```
POST https://web.eu.tectonic.remarkable.com/import/v1/files
Authorization: Bearer <user token>
content-type: application/epub+zip
rm-meta: <base64 of {"parent":"","orientation":"portrait","convert":true,"file_name":"reMarkable"}>
rm-source: RoR-Browser
<the file>
→ 201 {"docID": "…", "hash": "…"}
```

It answers with `access-control-allow-origin: *`. The design's T16 expected `POST /doc/v2/files`; today it is `/import/v1/files`.

### Errors

Every sync call during the spike succeeded. The status codes for an expired session, a revoked device, a conflict and a refused file were not observed: open.

### Housekeeping

- **Deleting blobs:** no client was seen deleting a blob; old blobs are simply no longer referenced. Whether they count against storage: unknown.
- **Removing a device (PA-4):** the device list has `DeletedAt`, so devices are removed softly. The call could not be seen: the desktop app's sign-out never reached the cloud through the proxy (and it signed out locally anyway). Open.

**In the code:** — (filled in by later tickets)

---

## What YoLeo never does (SH-6)

- Touch an item it did not create. Every write names an item YoLeo created in this run, or the folder the user chose.
- Empty the trash, or delete anything except what the user asked to delete.
- Write schema 3, or a document without all of its files.
- Read, store or log a cookie, token, pairing code, upload token, signed address, events address or the account's e-mail (SE-5).
- Call any reMarkable host the manifest does not list (SE-6).

---

## Open questions

| # | Question | What we tried | Why it is open |
|---|---|---|---|
| 1 | Exact sync pairing call with a code, and what a malformed, expired or used code returns | Desktop app sign-in | The app pins its own connection |
| 2 | Status codes for an expired or tampered session, a revoked device, a conflict | Open client | It cannot provoke them safely |
| 3 | Size limit of the sync path | — | Not tried; the web API limit (200 MiB) is known |
| 4 | Whether the 1-file items in a real root are folders; a folder rule without reading names | Counting files per item in the root | Needs reading the owner's own items |
| 5 | Does a device removal exist as a call; does signing out remove the device | Desktop app sign-out | Its request never reached the cloud |
| 6 | Do unreferenced blobs count against storage | — | Not observable from traffic |
| 7 | Event stream: does it need the login cookie; does it end after `timeout`; can an address be reused; can an extension read it (`fetch` or `EventSource`) | Watching the web app | Not measured |
| 8 | ~~What a signed-out `Folders` or `Document` answers~~ | Answered 2026-12-04: see "Signed out" and "Reading" | — |
| 9 | How the Internal API announces changes | Desktop app | Pinned |
| 10 | Whether other regions use other hosts (`web.<region>.tectonic…`) | — | Only an EU account was observed; the events address comes from the API anyway |

---

## Observing the cloud

**YoLeo's own requests are checked with the recorder** (`npm run record:cloud`): a development-only extension that runs the library's scenarios against the real cloud, inside `/YoLeo-test`, behind the safeguards of "Test account", and saves each recording sanitised, for Jest to replay with no network (SH-8, MA-5, SE-6). How it works, and when to record again: ["Recorded scenarios" in the library's design](../../../docs/design/remarkable-cloud.md#recorded-scenarios). A replay that fails after a web-app release shows exactly which request changed.

The rest of this section is how to watch **other clients'** traffic (the web app, an open client), to answer an open question or to compare a document YoLeo made with one reMarkable made. Takes about ten minutes to set up. Raw captures hold tokens, cookies and the names of the user's documents: keep them outside the repo and delete them when done.

### Set up (macOS)

1. Install [mitmproxy](https://mitmproxy.org/) (a tool on the Mac, not a project dependency):
   ```bash
   brew install mitmproxy
   ```
2. Run `mitmdump` once so it creates its certificate in `~/.mitmproxy/`, then trust it (needs the Mac's password):
   ```bash
   sudo security add-trusted-cert -d -p ssl -p basic -k /Library/Keychains/System.keychain ~/.mitmproxy/mitmproxy-ca-cert.pem
   ```
3. In Chrome, turn HTTP/3 off (`chrome://flags/#enable-quic` → Disabled, relaunch): Chrome refuses a locally trusted certificate over HTTP/3 and the event stream would be missed.
4. Save this as `sse_log.py` next to the captures. It lets the event stream flow through and writes what it says to `events.log`:
   ```python
   import os, time
   from mitmproxy import http
   LOG = os.path.expanduser('~/captures/events.log')
   def responseheaders(flow: http.HTTPFlow):
       if flow.response.headers.get('content-type', '').startswith('text/event-stream'):
           with open(LOG, 'a') as f: f.write(f"## {time.strftime('%H:%M:%S')} OPEN {flow.request.pretty_host} status={flow.response.status_code}\n")
           def stream(chunk: bytes) -> bytes:
               with open(LOG, 'a') as f: f.write(f"## {time.strftime('%H:%M:%S')} CHUNK {len(chunk)}b\n{chunk.decode('utf-8', 'replace')}\n")
               return chunk
           flow.response.stream = stream
   ```

### Record

One recorder for the whole session, watching only Chrome (and, optionally, a client on port 8080), and decrypting only reMarkable hosts; everything else passes through unread:

```bash
mitmdump --mode 'local:Google Chrome' --mode regular@127.0.0.1:8080 \
  --allow-hosts '.*remarkable\.(com|engineering)' -s sse_log.py \
  --set hardump=$HOME/captures/session.har -w $HOME/captures/session.flows
```

- macOS asks once to allow mitmproxy's network extension ("Mitmproxy Redirector").
- **Quit Chrome completely (⌘Q) and reopen it after starting the recorder**: connections Chrome already has open are not seen.
- Do one scenario at a time and note the time of each: the sanitiser splits the session by time.
- `storage.googleapis.com` (the upload's second step) is outside `--allow-hosts` and is not decrypted; add it to see that step.
- A Python client (such as `remarkable-mcp`) ignores the Mac's keychain. Run it with `HTTPS_PROXY=http://127.0.0.1:8080` and `REQUESTS_CA_BUNDLE` pointing to a file with the system's certificates plus `~/.mitmproxy/mitmproxy-ca-cert.pem`.
- The reMarkable desktop app refuses the proxy for everything after sign-in (its connections to `internal.cloud.remarkable.com` and `eu.tectonic.remarkable.com` end at the handshake), so only its sign-in page can be watched.

### Sanitise

```bash
node scripts/sanitise_capture.js ~/captures/session.har ~/captures/upload-pdf.json \
  --scenario upload-pdf --keep-ids <ids of the items the session created> \
  --from 2026-12-03T11:25:00Z --to 2026-12-03T11:25:40Z \
  --events ~/captures/events.log --from-local 12:25:00 --to-local 12:25:40
```

It replaces every token, cookie, signed address, upload token, events address, e-mail address, account id and user name with a placeholder, keeps only an allowlist of headers, drops static files and other hosts, and **drops every exchange that mentions an item not in `--keep-ids`**. It refuses to write the file if any replaced value is still in the output. Then search the repo before committing.

### Clean up

```bash
sudo security delete-certificate -c mitmproxy /Library/Keychains/System.keychain
rm -rf ~/captures ~/.mitmproxy
```

Delete `/Applications/Mitmproxy Redirector.app` (macOS removes its network extension at the next restart), set Chrome's HTTP/3 flag back to Default, and `brew uninstall mitmproxy` if it is no longer needed.
