# Contributing

This is a single-owner project with an agent executor. The rules below keep a public repository safe and auditable.

## Before you change anything

1. Read `AGENTS.md`, `docs/STATE.md`, and the relevant ADR/spec.
2. Check `docs/skills/INVENTORY.md` before reaching for a tool or capability that is not already declared for this phase.
3. If the change touches an interface, schema, dependency, protected path, or deployment, write or amend an ADR first.
4. Open an issue using the matching form. A PR without an issue is acceptable only for a typo or a one-line docs fix.

## Branches and commits

- `feat/<short>`, `fix/<short>`, `docs/<short>`, `chore/<short>`, `infra/<short>`.
- Conventional Commits. One logical change per commit.
- No secrets, student data, course content, or generated media in any commit. The repository is public.

## Pull requests

Use the PR template. A PR is ready only when:

- CI is green on the exact SHA.
- The evidence block lists the commands run, the counts, and the artifact digests.
- The “not verified” section is honest.
- The ADR/spec/STATE updates are included when required.
- The naming guard passes.

## Review

`main` is protected by a ruleset with required checks and a review. The owner account is the only reviewer; the agent may not approve its own work. Emergency bypass is recorded in the PR and the STATE file.

## Security

Never paste a secret into an issue, PR, commit, or discussion. Use GitHub private vulnerability reporting for security issues. See `SECURITY.md`.
