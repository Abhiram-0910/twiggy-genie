# AGENTS.md: rules for every agent on twiggy-genie

Rules only, under 12,000 characters.

## Start
If the main working folder (the first line of `git worktree list`) holds an `AGENTS.local.md`, read it first and
follow it. Git ignores that file. Never guess a missing fact: ask.

## Working together
- One branch and one copy per agent. Never share a working tree.
- Every agent but the lead writes what it did to `log/<agent>.md` on its own branch. The lead reads it at the merge and
  takes it out: `main` holds no logs, only [docs/ai-usage.md](docs/ai-usage.md).

## Never
- Commit `.env` or a key. Use `--no-verify`.
- Edit a migration that has run. Write a new one.
- Add an AI trailer to a commit. Put fake data in anything that will be shown.

## Conventions
Only what cannot be seen by reading the code.

## Files not to touch
Generated or hand-reviewed files.

## Done means
Tests, typecheck and lint ran in this session, and their real output is in the report.
