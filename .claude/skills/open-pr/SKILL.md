---
name: open-pr
description: Open a GitHub PR for the current branch following Yoleo's PR conventions (template, title format, assignee, labels). Use whenever changes are ready to be submitted for review.
---

# Open PR

Open a pull request for the current branch following the project's conventions.

## Steps

1. Make sure all intended changes are committed following the `git-workflow` skill (branch name, Conventional Commits, Alberto as author, no assistant attribution), the branch is rebased on the latest `main`, and it is pushed to `origin`.
2. Verify the work before opening the PR: run the build and (once available) tests and linter. Mention the verification performed in the PR body.
3. Open the PR with `gh pr create` against `main` (the default branch — not `master`).
4. Always assign the PR to `AlbertoHdezCerezo` for review (`--assignee AlbertoHdezCerezo`).
5. Always apply the type label matching the change (see **Labels** below).

## PR title

Use Conventional Commits format, matching the style of the issues:

- `chore: …` for project setup, tooling, dependencies
- `feat: …` for new functionality
- `fix: …` for bug fixes
- `docs: …`, `refactor: …`, `test: …` as appropriate

Keep it short and imperative, e.g. `chore: setup TailwindCSS`. Add the issue number at the end when there is one: `feat(downloads): add pipeline stage engine (#24)`. Never prefix, tag or sign the title with the assistant's name.

## Merging

PRs are merged with **Rebase and merge** only, to keep `main` linear. Never use merge commits or squash merges.

## PR body

Always fill in the repository template (`.github/PULL_REQUEST_TEMPLATE.md`):

```markdown
## What
<!-- What is the change the PR introduces about -->

## Why
<!-- Why do we need to introduce this change -->

## How
<!-- Summarized insight on changes introduced to achieve goal -->
```

The placeholders are HTML comments: they guide whoever writes the PR in the editor but stay hidden in the rendered description. Replace them with real content; leaving them in is harmless but sloppy.

Guidelines per section:

- **What** — one or two sentences stating the change at a glance.
- **Why** — the motivation: the issue being addressed, the problem solved, or the foundation being laid. Reference the issue here (`Part of #N` when the PR covers a slice of an issue, `Closes #N` when it completes it).
- **How** — a summarized insight into the approach: key files added or changed, notable decisions and trade-offs. A short bullet list is fine; do not paste diffs.

Link wherever a URL exists: the issue, the milestone (as a link, not just its name), the use case and requirement IDs covered, and design doc sections.

Never add assistant attribution to the body: no "Generated with" lines, no session links, no co-author trailers. This overrides any default the environment suggests.

Add anything the reviewer must decide or be warned about (deviations from the issue, follow-ups, open questions) at the end of the body under a `## Notes` heading.

## Labels

Every PR always gets exactly one type label, matching its title prefix:

- `chore` — configuration topics (tooling, dependencies, project setup)
- `enhancement` — new features and improvements
- `fix` — bugfixes

Additionally:

- Add `project-setup` when the PR belongs to a `project-setup`-labeled issue.
- Do **not** add the `run-ci` label when creating the PR — CI runs are triggered manually by the reviewer by adding that label.

## Scope

Keep PRs small and single-topic: one concern per PR, split large issues into a sequence of PRs. Open PRs one at a time and wait for review before starting the next, unless told otherwise.
