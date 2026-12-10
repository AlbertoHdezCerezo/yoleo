# YoLeo

A browser extension (Chrome and Firefox, Manifest V3) that sends a document link to a reMarkable tablet in one or two clicks. Owner: Alberto Hernandez Cerezo (`AlbertoHdezCerezo`). Everything written for the project is in **English**.

## Where the knowledge lives
- `docs/requirements/`: the requirements specification (goals G1–G3, business events, use cases `UC<n>`, requirements by prefix `PA-`, `DL-`, `SE-`, …, glossary). Every ID is its own heading (`### DL-2`), linked as `docs/requirements/functional-requirements.md#dl-2`. Find one with `grep -rn '^### DL-2$' docs/requirements/`.
- **Never edit `docs/requirements/` by hand.** It is generated, together with the PDF Alberto reads, from the specification sources outside the repo. Sections 2–6 (constraints, facts, assumptions) and 8 (data model) are only in the PDF; ask Alberto when you need them.
- Technical design: the section "C4 model, consolidated for level 4" of the [technical design doc](https://claude.ai/artifact/J6mB98y49gd6iWibTa5ouc) wins over its earlier draft sections.
- **Start from the ticket.** Read the ticket and the sections it links; do not read the whole of `docs/` or the design doc.
- If the requirements, the design and the code disagree, ask Alberto; do not settle it silently.

## Rules
- **Alberto is always the author.** Never sign, tag or credit the assistant in branches, commits, PRs or issues. See the `git-workflow` skill.
- **Encryption is deferred** in the first version: no YoLeo password, no lock. SE-1 – SE-3, PA-8, PA-9 and UC57 are parked.
- **The memory cap is deferred**: the background worker limits how many jobs run in each lane, not the memory they hold. PE-11 (400 MB, "Waiting: YoLeo is already holding as much as it can") is parked.
- Never commit, log or show tokens, pairing codes or keys (SE-5). Tests against the real reMarkable cloud use the test account only, and run on demand.
- Ask before adding any dependency.
- **Build UI from the components that exist**, in the UI framework's base components (`src/lib/ui_framework/components/`) first: never hand-build a button, link, icon, text, count or label a component already draws, nor put its class constants on an element of your own. Adapt it with slots, variants and classes; add a missing look to the component itself. See "Build from the components that exist" in `docs/design/components.md`.
- To the user it is always a "download", never an "upload".
- Small, single-topic PRs, one at a time unless told otherwise.
- Every PR is reviewed by the `code-reviewer` agent before it opens, and again before a substantial update; blocking findings are fixed first (see `git-workflow`).

## Skills
`git-workflow` (branches, commits, PRs, merging), `plan-milestone` (milestones), `write-ticket` (issues), `code-quality` (the checklist code is written and reviewed against).

## Agents
`code-reviewer` (`.claude/agents/code-reviewer.md`): reviews a branch or PR against its ticket and `code-quality`, and returns labelled findings with a verdict.

## Commands
```bash
npm run dev            # extension (hot reload) + Storybook on :6006 + registries watcher
npm run build          # Chromium; build:firefox, build:edge
npm run dev:landing-page  # the website on :5173 (hot reload); build:landing-page writes dist/landing_page
npm test               # Jest
npm run test:accessibility  # axe on every story, headless Chromium
npm run lint           # StandardJS (lint:fix to autofix)
```
CI is opt-in: it runs when the `run-ci` label is added to a PR.
