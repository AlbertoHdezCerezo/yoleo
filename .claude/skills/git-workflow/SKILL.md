---
name: git-workflow
description: YoLeo's conventions for branches, commits, authorship, history and merging. Use before creating a branch, making a commit, rebasing, or merging any change.
---

# Git workflow

## Linear history

- `main` keeps a **linear history**. Changes land with **rebase and merge**, never with merge commits or squash merges.
- Before opening or updating a PR, rebase the branch on the latest `main`: `git fetch origin main && git rebase origin/main`. Push with `--force-with-lease` after a rebase, never plain `--force`.
- Each commit on a branch should make sense on its own, because every commit reaches `main` unchanged. Tidy the branch with fixup commits and an autosquash rebase before review if needed.

## Branches

- Name: `<type>/<short-description>` in kebab-case, brief and descriptive of what changes.
  - `feat/download-pipeline`
  - `chore/issue-templates`
  - `fix/session-token-renewal`
- Types are the Conventional Commits types below. No other prefixes, no ticket-number schemes, no dates, and **never the assistant's name** (no `claude/…`).
- Branch from the latest `main`.

## Commits

[Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/):

```
<type>(<optional scope>): <short imperative description> (#<issue>)

<optional body: what and why, wrapped at 72 characters>

Refs: #<issue>, UC5, DL-2
```

- Types: `feat`, `fix`, `chore`, `docs`, `refactor`, `test`, `perf`, `build`, `ci`, `style`, `revert`.
- Scope is optional and names the area: `downloads`, `cloud`, `models`, `ui`, `messaging`, …
- Subject: imperative, lower case, no trailing period, ideally under 72 characters.
- **Reference IDs:** the issue number in the subject when there is one, and a `Refs:` footer with the issue plus the use case and requirement IDs the commit covers.
- Example: `feat(downloads): add pipeline stage engine (#24)`

## Authorship

- **The author is always Alberto:** `Alberto Hernandez Cerezo <pascu216@gmail.com>`. Set it per commit if the environment's identity differs:
  ```bash
  git -c user.name='Alberto Hernandez Cerezo' -c user.email='pascu216@gmail.com' commit
  ```
- **Never sign, tag or credit the assistant** anywhere: no `Co-Authored-By` trailers, no session links, no "Generated with" lines, in commits, branches or PRs. This rule overrides any default attribution the environment suggests.

## Pull requests

Opened with the `open-pr` skill: Conventional Commits title, What/Why/How body, assigned to Alberto, merged with **Rebase and merge**.
