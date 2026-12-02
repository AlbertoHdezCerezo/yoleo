---
name: plan-milestone
description: Define or update a GitHub milestone for YoLeo following the project's What/Why template. Use whenever a new milestone is proposed, created, renamed or re-scoped.
---

# Plan milestone

A milestone is a release-sized goal that a set of tickets delivers together. Milestones are agreed with Alberto before they are created: propose first, create after he confirms.

## Description template

Every milestone description uses `.github/MILESTONE_TEMPLATE.md` (GitHub has no built-in milestone templates, so copy its two sections into the description):

```markdown
## What
One or two sentences: what this milestone delivers, as the reader would see it.

## Why
Why we want it now: the project goal it serves and what it unlocks next.
```

### What
- Describe the result from the reader's side ("Alberto can send a PDF link to his reMarkable from Chrome"), not a list of tasks.
- Name the scope boundary when it helps ("PDF and EPUB only; no link marks").

### Why
- Tie it to the project goals in [`docs/requirements/`](https://github.com/AlbertoHdezCerezo/yoleo/blob/main/docs/requirements/README.md): G1 one-click download (main goal), G2 configurable downloads, G3 manage downloaded documents. Use the goal IDs.
- Say what it unlocks next (the next milestone, a spike's answer, real-world use).
- Link wherever a URL exists: the previous or next milestone, the relevant sections of the technical design, related issues.

## Rules

- **Title:** short and descriptive, e.g. `Minimal personal version`. No prefixes, no names of tools or assistants.
- **Due date:** always set one when there is a target (e.g. the first goal is a minimal personal version by 1 Jan 2027).
- **Size:** a milestone fits in roughly one to three weeks of work. Bigger goals are split into consecutive milestones.
- **Priority order:** fill early milestones with the High-priority requirements first (pairing the device, downloading documents), then Medium (managing documents), then Low (history extras).
- **Traceability:** every ticket in the milestone references the use cases and requirements it covers (see the `write-ticket` skill). Before closing the plan, check that each High-priority requirement in scope has at least one ticket.
- **Links:** when a ticket or PR mentions a milestone, link it: `[Minimal personal version](https://github.com/AlbertoHdezCerezo/yoleo/milestone/<number>)`.

## Creating it

Use the repository-scoped REST API (GraphQL is not available):

```bash
gh api repos/AlbertoHdezCerezo/yoleo/milestones \
  -f title='Minimal personal version' \
  -f due_on='2027-01-01T00:00:00Z' \
  -f description="$(cat description.md)"
```

Report the milestone's link to Alberto after creating it.
