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

## Phase 1 (not started)

| Item | Status |
|---|---|
| Monorepo application skeleton | Planned |
| Auth + entitlement ledger | Planned |
| Staging compose + backups | Planned |
| Project board creation | Blocked on `project` scope |
