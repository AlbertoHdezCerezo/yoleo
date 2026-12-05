# reMarkable cloud fixtures

Golden files and recordings for the reMarkable cloud libraries, made during the protocol spike ([#33](https://github.com/AlbertoHdezCerezo/yoleo/issues/33)) on 2026-12-03. What each fact means is in [`src/lib/remarkable_cloud/PROTOCOL.md`](../../../src/lib/remarkable_cloud/PROTOCOL.md).

Everything here is about items the spike created in `/YoLeo-test` (SH-6). No token, cookie, e-mail address or account id is in these files (SE-5): where one appeared, it is a placeholder such as `SESSION-TOKEN`, `UPLOAD-TOKEN`, `EVENTS-ID` or `REDACTED`.

## `golden/internal_api/`: the sync protocol (InternalApi)

Byte-exact files as reMarkable's own backend wrote them, rebuilt from the observed traffic and **checked against the SHA-256 the cloud reported for each**, unless noted.

| File | What it is |
|---|---|
| `folder_index_v4.txt` | Index of a folder made by the web app (schema 4). Hash checked. |
| `folder.metadata`, `folder.content` | Its two files. `.metadata` has no trailing newline; `.content` is `{\n}\n`. Hashes checked. |
| `pdf_document_index_v4.txt` | Index of a PDF sent through the web app: `.content`, `.metadata`, `.pagedata`, `.pdf`. Size matches the recording (517 bytes); its own hash was not recorded. |
| `pdf_document.metadata`, `pdf_document.content` | Its JSON files. Hashes checked. |
| `test_document.pdf` | The PDF itself, made for the spike. Hash checked. |
| `epub_document_index_v4.txt` | Index of an EPUB sent through the web app. Size matches (518 bytes). The `.epub` file is not included: it was zipped with the time of day in it, so it cannot be rebuilt byte for byte. |
| `epub_document.metadata`, `epub_document.content` | Its JSON files. Hashes checked. |
| `document.pagedata` | `Blank\n`, the same in every new document. Hash checked. |
| `root_index_v4.txt` | A root index holding only the three items above, **assembled** with the observed rules (entries sorted by id, info line `0:.:<count>:<sum of sizes>`). Not a real root: the real one lists the whole library. |
| `folder_index_v3_open_client.txt`, `folder_open_client.metadata` | The same folder after an open client (`remarkable-mcp`) renamed it: it rewrote the index in **schema 3** inside a schema 4 root. Kept as an example of what YoLeo must not write. Hashes checked (schema 3 hashes the joined file hashes, not the text). |

The folder's `visibleName` is `YoleTest`: the name it had when the web app wrote it.

## `golden/web_api/`: the web app's API (WebApi)

`operations.json` holds the GraphQL operations the web app sent, with their exact query text, example variables, answers and errors (too large, signed out). `Folders`, `FolderDetails`, `Document` and `LibraryGeneration` were recorded on 2026-12-04 on test items, with extra answers under `answers` (a trashed document, an unknown id, the top level, a trashed folder). The operations listed in `_seenButNotRecordedInFull` were seen but not recorded; capture them again when the WebApi needs them.

## `golden/events/`: live changes (EventsApi)

- `events_url.json`: the answer that gives the address of the event stream.
- `library_events.txt`: a server-sent-events stream as it arrives: a keep-alive (`timeout`), then `libUpdate` and `libUpdateV2` for a created folder, an upload, a move to the trash and a recursive delete.

## `recordings/`: YoLeo's own requests, recorded

One `<scenario>.json` per scenario of `test/support/remarkable_cloud/scenarios/` ([#63](https://github.com/AlbertoHdezCerezo/yoleo/issues/63)): every request the library sent to the real cloud while it ran, and the answer, in order; for the event stream, its pieces with the time between them. The recorder (`npm run record:cloud`) made them on the owner's account, each inside a workspace it created in `/YoLeo-test` and deleted afterwards, and sanitised them before saving: the account is `FAKE`'s, every secret a placeholder, and every item the run did not create has a fake id (`00000000-0000-4000-8000-…`) and a fake name (`Folder 1`). Only the ids of the workspace and of what the run created are real, and those items are gone.

`npm run test:integration` replays them with no network (`scenarios.test.js`), and `promises.test.js` checks each one again for anything shaped like a secret (SE-5), a host PROTOCOL.md does not name (SE-6), or an item the run did not create (SH-6). How to record them again: ["Recorded scenarios" in the library's design](../../../docs/design/remarkable-cloud.md#recorded-scenarios). Read the diff before committing a new recording.

`scripts/sanitise_capture.js` still turns a mitmproxy capture of another client into a recording of its own (PROTOCOL.md, "Observing the cloud"), to answer an open question; such captures are not committed here.
