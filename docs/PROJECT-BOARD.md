# Project Board (source-controlled fallback)

GitHub Projects v2 creation is blocked by the authenticated token's missing `project` scope. This file is the Phase 0 board until the owner authorizes `gh auth refresh -s project` and the live board is created.

## Phase 0

| Item | Status | Evidence |
|---|---|---|
| Public repository `dr-pargal-academy` | Done | https://github.com/AhmedFayala/dr-pargal-academy |
| Ruleset `main-protection` | Done | ruleset id 29192522 |
| Secret scanning + push protection | Done | `security_and_analysis` |
| CodeQL code scanning | Done | `codeql` run success |
| Dependabot alerts + updates | Done | config + settings |
| AGENTS.md, STATE, ADRs 0001–0010 | Done | repository |
| K1 storage | Partial | local pass; Egyptian leg blocked |
| K2 transcode | Done (4K capacity-gated) | `docs/verification/K2.md` |
| K3 player | Emulator PASS; physical blocked | `docs/verification/K3.md` |
| K4 signing key | Done (registration deferred) | `docs/verification/K4.md` |
| Baseline load/disk + disk guard | Done | `docs/verification/PHASE0-BASELINE.md` |
| Phase 0 gate report | Written; awaiting owner decisions | `docs/verification/PHASE0-GATE.md` |

## Phase 1 (in progress)

**Sequencing ruling (2026-12-10):** backend first, completely. The admin dashboard moves after the backend increments and the owner-approved design phase D1. `design-tokens` and `i18n` remain foundation only until D1.

| Order | Item | Status |
|---|---|---|
| 1 | Increment 3 — database, roles, migrations | Delivered in PR #11, owner approval pending |
| 2 | Increment 4 — auth | Planned |
| 3 | Increment 5 — entitlement ledger | Planned |
| 4 | Increment 7 — staging ingress | Planned |
| 5 | Increment 8 — backups + restore drill | Planned |
| 6 | Increment 9 — monitoring + alerting | Planned |
| 7 | Increment 10 — Phase 1 exit gate | Planned |
| 8 | D1 — owner design phase | Planned |
| 9 | Increment 6 — admin dashboard | Planned |
| — | Increment 1 — monorepo skeleton | Delivered, PR #7 |
| — | Increment 2 — contracts (amended) | Merged, `58d7b46` (PR #8) |
| — | Project board creation | Blocked on `project` scope |
