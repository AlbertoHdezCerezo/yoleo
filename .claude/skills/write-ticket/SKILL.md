---
name: write-ticket
description: Write or update a YoLeo GitHub issue (ticket) with the References/What/Why/How template, traced to use case and requirement IDs. Use whenever a ticket is proposed, created, refined or moved to Ready.
---

# Write ticket

Tickets are written together with Alberto: propose the text first, create the issue after he confirms (unless he says to go ahead on his own).

## Template

Every issue uses `.github/ISSUE_TEMPLATE/ticket.md`:

```markdown
## References
- **Milestone:** [<milestone name>](https://github.com/AlbertoHdezCerezo/yoleo/milestone/<number>)
- **Use cases:** [UC5](https://github.com/AlbertoHdezCerezo/yoleo/blob/main/docs/requirements/use-cases.md#uc5), … (or "none")
- **Requirements:** [DL-2](https://github.com/AlbertoHdezCerezo/yoleo/blob/main/docs/requirements/functional-requirements.md#dl-2), … (or "none")
- **Design:** [Download pipeline](<link to the design section>), … (or "none")
- **Related:** #12, … (or "none")

## What
## Why
## How
```

### References
The References are how whoever picks the ticket up finds its context: they read the ticket and the sections it links, nothing else. So link precisely.

- **Use cases and requirements** link to their entry in `docs/requirements/`. Every ID is its own heading there, so its anchor is the ID in lower case: `docs/requirements/functional-requirements.md#dl-2`, `docs/requirements/use-cases.md#uc5`. Use the exact IDs (`UC<n>`, `DL-<n>`, `PA-<n>`, `PE-<n>`, `SE-<n>`, …). List every ID the ticket covers, or write "none" (e.g. tooling).
- **Design** links the sections of the technical design the work follows: the section "C4 model, consolidated for level 4" of the [technical design doc](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc), until it moves to `docs/design/`. Link the section, not just the document.
- Issues are read on GitHub, so links are absolute: `https://github.com/AlbertoHdezCerezo/yoleo/blob/main/docs/...`. Find the right entry with `grep -rn '^### DL-2$' docs/requirements/`.
- The milestone is always a link, not just a name. Related issues and PRs as `#N`.
- `docs/requirements/` is generated from the specification sources and never edited by hand. If a requirement is missing, wrong or contradicts the design, raise it with Alberto; the fix goes into the specification first.
- Parked requirements (SE-1 – SE-3, PA-8, PA-9 and UC57 while encryption is deferred; PE-11 while the memory cap is deferred) are not referenced as covered.

### What
What the ticket is about and what we will do, in plain words. One short paragraph.

### Why
Why we need it: the requirement or risk it covers, what it unblocks, which milestone goal it serves.

### How
- Filled in when the ticket moves to **Ready** (it may be empty in Backlog).
- Written for someone with very little context. Use as many paragraphs and code snippets as needed: which parts change, how they work together, what the reader sees.
- Plain, human-friendly language first; code snippets complement it (public interfaces, usage examples, data shapes, the stages of a state machine). Keep snippets short and runnable-looking, in JavaScript (ESM, JSDoc types).
- Follow the technical design and say which sections the How relies on (they also go under References › Design).

## Title

Conventional Commits style, matching branches, commits and PRs (see `git-workflow`): `feat: download pipeline engine`, `chore: …`, `fix: …`, `docs: …`, `test: …`, `refactor: …`. Spikes use `chore:` plus the `spike` label. Never prefix or tag anything with the assistant's name.

## Labels and board

- One type label: `enhancement` (feat), `fix`, `chore`, `documentation` (docs).
- Area and spike labels when they exist.
- Assign to `AlbertoHdezCerezo`.
- Set the milestone.
- Board statuses: Backlog → Ready → In progress → In review → Done. A ticket enters Ready only when its How is written and agreed.

## Size

One ticket = one PR-sized change where possible (see `git-workflow`, "Pull requests › Scope"). Split larger work into several tickets in the same milestone and link them under Related.

## Creating it

Use the repository-scoped REST API:

```bash
gh api repos/AlbertoHdezCerezo/yoleo/issues \
  -f title='feat: download pipeline engine' \
  -f body="$(cat ticket.md)" \
  -F milestone=1 \
  -f 'labels[]=enhancement' \
  -f 'assignees[]=AlbertoHdezCerezo'
```

Report the issue's link to Alberto after creating it.
