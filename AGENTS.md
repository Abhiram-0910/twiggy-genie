# AGENTS.md: rules for every agent on twiggy-genie

Rules only, under 12,000 characters. What is settled stands in `CONTEXT.md`, what is current in `STATE.md`.

## Start
Read `CONTEXT.md` and `STATE.md` to the last line and continue from "Next action". If the commit in
`STATE.md` differs from `git log -1`, trust the code and say so. Never guess a missing fact: ask.

## Working together
- One branch and one copy per agent. Never share a working tree.
- Only the lead session changes `CONTEXT.md` and `STATE.md`, in the same commit as the work or right after
  it. Every other agent writes `log/<agent>.md`.
- A new save raises the save number in the first and the last line of the file.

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
