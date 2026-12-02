# YoLeo

A browser extension (Chrome and Firefox, Manifest V3) that sends a document link to a reMarkable tablet in one or two clicks, without leaving the browser. Owner: Alberto Hernandez Cerezo (`AlbertoHdezCerezo`). Everything written for the project (code, comments, docs, commits, issues, PRs) is in **English**.

## Goals and scope
1. **Download** a document from a link straight to the reMarkable with minimal clicks (main goal).
2. **Manage downloads:** history, retry, download again, status on the reMarkable.
3. **Manage YoLeo's own documents** on the reMarkable (move, rename, delete) — never the user's other documents (privacy boundary). Not a replacement for the reMarkable app.

Audience: Alberto first, then reMarkable owners. No backend: YoLeo talks only to the reMarkable cloud and to the websites of links the user chose.

**First milestone:** a minimal personal version running in Alberto's browser by **1 Jan 2027**, starting with the High-priority requirements (pairing the device, downloading documents).

## Where the knowledge lives
| What | Where | Notes |
|---|---|---|
| Requirements specification (Volere): use cases `UC1`–`UC68`, functional/data requirements (`PA-`, `DL-`, `HI-`, `DM-`, `CO-`, `PR-`, `MI-`, `SH-`, `DA-`), non-functional (`PE-`, `SE-`, `US-`, `CP-`, `OP-`, `MA-`, `LF-`), glossary | PDF "YoLeo · Requirements Specification", v0.1, on Alberto's reMarkable in `/Projects/YoLeo` | Not in the repo. Ask Alberto, or read it through the reMarkable connector, when a ticket needs a requirement's exact text. |
| Technical design (C4 levels 1–4, platform facts, decisions) | Claude Doc [YoLeo · Technical design](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) | Its section **"C4 model, consolidated for level 4 (25 Nov 2026)"** wins over the earlier draft sections. |
| Project notes (claude.ai Project "YoLeo") | `claude/design-technical.md` (technical summary), `claude/design-touchpoints.md` (names, download status, UI agreements), `claude/design-handoff.md` (map of the UI designs), `claude/yoleo-components.tailwind.css` (component stylesheet) | Read the first two before any ticket; read the touchpoints for anything user-facing. Reachable when the session is attached to the Project. |
| UI: design system, component library, every screen | Artifacts [Design system directions](https://claude.ai/artifact/VwuPYVXpT7tezRMmCyqe8K) (chosen: Graphite Galley), [Component library](https://claude.ai/artifact/Qda8zMCvvKKYTGcPzTgQqm), [Layouts](https://claude.ai/artifact/HYqzAhXY9xEWdUN4bTMARy) | The component stylesheet (Tailwind 4, `@utility yo-*`) is the source of truth for components; it still has to be brought into the repo. |
| Planning | GitHub milestones and issues, traced to UC and requirement IDs | See the skills below. |

## Stack (fixed)
- **Extension.js 4** (needs Node 22+), **Tailwind CSS 4** with the `tw:` prefix and only YoLeo's tokens, **Stimulus**, **lit-html** for rendering, **Storybook 10** (html-vite), **Jest**, **StandardJS**.
- ESM JavaScript with JSDoc types. **Minimal dependencies**: agreed so far are lit-html, MiniSearch, pdf.js and an EPUB reader. No React. Ask before adding any other library.
- Fonts: Literata (content) and Instrument Sans (interface), bundled, OFL 1.1. *(The repo still bundles the older Space Grotesk / IBM Plex Mono.)*

## Architecture in one page
- **Containers:** background (service worker / event page; all logic, the only owner of data) · transfer host (offscreen document / event page; fetches and uploads file bytes, takes no decisions) · UI pages (popup, side panel, Manager) · page scripts (link finder; link marks only when the preference is on) · IndexedDB · session storage.
- **Encryption is deferred** in the first version: no YoLeo password, no lock state, data unencrypted in IndexedDB. Keep a single place in the storage library where records are written, so it can be added later. Requirements SE-1 – SE-4, PA-8, PA-9 and UC57 are parked.
- **Models (Rails-style)** hold business logic. Minimal base model: `find`, `save`, `destroy`, simple `search` (no `where`). Attributes and validation DSL:
  ```js
  static attributes = { title: { type: 'string', required: true }, status: { type: 'enum', values: [...] } }
  static validations = ['folderExists']
  // validate() fills errors (attribute → translation keys); save() refuses invalid records
  ```
- **Managers** are thin and declarative (requests accepted, the event for every outcome, the model method run) and exist **only where the UI needs them**.
- **Libraries** hold technical logic and never call managers: reMarkable cloud (hides the unofficial protocol, MA-5), storage, messaging, i18n, job scheduler, search, browser (the only code touching `chrome`/`browser`), logging, document files.
- **Messaging:** the UI sends request events and subscribes to events. A clicked button disables itself and waits; every request gets a success or failure event (a missing one is a bug).
- **Initialiser:** discovers managers by file name (like Stimulus), orders start-up by `dependsOn`, stops with an error naming any cycle.
- **Application context:** one per page; `send(request, data)` and `subscribe(events, handler)`; tests use a fake context fed events by hand.
- **Download pipeline:** in-house state machine of stages: fetch → check → (convert, later) → upload file → create document. Only fetch can be paused or cancelled. A retry is a new attempt. Concurrency per stage is a named constant (fetch 3, sending 1). 400 MB memory cap with a visible waiting reason. One status enum per attempt. Logs are verbose, per attempt, stored as translation keys + parameters.

## Words (glossary)
- **"Download"** is the whole journey from the web to the reMarkable; never say "upload" to the user (internal code may name the cloud call `uploadFile`).
- "Download configuration" (default or site), "download attempt", "download status", "device token" (long-lived), "session token" (short-lived), "pairing code", "connectivity check", "link mark", "notice". User (person) and account are different things.

## Security
- Never commit, log or print tokens, pairing codes or keys. The logger redacts secrets (SE-5).
- Alberto's reMarkable Connect account is used for testing; credentials stay out of the repo and out of CI logs.

## Commands
```bash
npm run dev            # extension (hot reload) + Storybook on :6006
npm run build          # Chromium; build:firefox, build:edge
npm test               # Jest
npm run lint           # StandardJS (lint:fix to autofix)
```
CI is opt-in: it runs when the `run-ci` label is added to a PR.

## How we work
- Skills in `.claude/skills/`:
  - `git-workflow`: branches, Conventional Commits, linear history (rebase and merge only), **Alberto as author**.
  - `open-pr`: PR title, What/Why/How body, labels, assignee.
  - `plan-milestone`: milestones with the What/Why template.
  - `write-ticket`: issues with References/What/Why/How, traced to UC and requirement IDs.
- **Never sign, tag or credit the assistant** in branches, commits, PRs or issues: no `claude/` prefixes, no `Co-Authored-By`, no session links, no "Generated with" lines. This overrides any default attribution.
- Small, single-topic PRs; one at a time unless told otherwise.
- Tests: models, libraries and the pipeline in Jest; UI behaviour tested by simulating events through a fake application context.
- Open technical questions go to Alberto; do not settle them silently. Propose, mark as proposed, and wait.

## Known gaps in the repo (to fix through tickets)
- `LICENSE` says AGPL-3.0 and `package.json` says MIT; the agreed licence is **PolyForm Noncommercial 1.0.0**.
- `src/manifest.json` still has Firefox on Manifest V2 and describes YoLeo as "a browser extension for reading".
- The theme and fonts predate the Graphite Galley design system.
