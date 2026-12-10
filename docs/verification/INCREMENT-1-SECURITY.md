# Increment 1 — security scan record

**Date:** 2026-12-10.
**Scope:** commit `04e3f4d` (`feat(phase1): monorepo skeleton and pinned toolchain smoke`).
**Policy:** static scans only; no dynamic scan; no unbounded agent run.

## Bounded Strix attempt — blocked

| Item | Value |
|---|---|
| Command | `strix -t . -n -m quick --scope-mode diff --diff-base origin/main --max-budget 1.00 --max-turns 8 --fail-on high` |
| Turn cap | 8 |
| Budget cap | USD 1.00 |
| Target | isolated clone at `04e3f4d`, diff against `origin/main` |
| Result | **LLM CONNECTION FAILED** before any scan; Strix reported missing credentials |
| Cause | the configured endpoint `http://127.0.0.1:4100/v1` has no listener (`ss -lntp` empty; curl connection refused) |
| Findings produced | none — no scan ran |
| Dynamic scan | none attempted |

The endpoint is a local service outside this task's scope. It was not started: opening a new listener requires authorization (SOUL S-04). The attempt failed closed and consumed no scan budget.

**Obligation:** the Strix static review remains **owed at the Phase 1 exit gate**, with the same caps (`--max-budget 1.00 --max-turns 8`, quick mode, diff scope). It stays blocked until the local endpoint is running; starting it is an owner action, not a repository task.

## Deterministic static checks run instead

| Check | Command | Result |
|---|---|---|
| Semgrep | `semgrep scan --config p/typescript --config p/nodejs --metrics off --severity ERROR --error apps services packages tools/guards/src` | 24 rules, 30 files, **0 findings**, exit 0 |
| Trivy vulnerabilities | `trivy fs --scanners vuln --include-dev-deps --severity HIGH,CRITICAL pnpm-lock.yaml` | **0** HIGH/CRITICAL, exit 0 |
| Gitleaks | `gitleaks detect --source . --redact --exit-code 1` | 15 commits, **0 leaks**, exit 0 |
| pnpm audit | `pnpm audit --audit-level high` | **0** known vulnerabilities, exit 0 |

## Limits

- CodeQL currently scans GitHub Actions only, not TypeScript; adding `javascript-typescript` to the CodeQL matrix is a later workflow decision.
- Semgrep ran 24 registry rules at ERROR severity; it is not a full taint analysis.
- No DAST, no dynamic probing, no student data, no production target.
- A Strix static review remains the planned Increment 10 gate; it requires the local LLM endpoint to be running.
