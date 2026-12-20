# Architecture Decision Records

One decision per file. Status is `Accepted`, `Superseded`, or `Rejected`. An accepted ADR is not rewritten; a later ADR supersedes it.

| ADR | Title | Status |
|---|---|---|
| 0001 | Public repository on GitHub Free | Accepted |
| 0002 | Monorepo, runtime, and toolchain | Accepted |
| 0003 | Deployment topology on `myai` | Accepted |
| 0004 | Storage and playback protection | Accepted |
| 0005 | Data model and entitlement ledger | Accepted — the "No RLS in v1" clause is superseded by ADR-0015 on its adoption |
| 0006 | Identity, sessions, and consent | Accepted |
| 0007 | Content pipeline and delivery ladder | Accepted |
| 0008 | Android distribution, signing, and updates | Accepted |
| 0009 | Observability, backups, and disk floor | Accepted |
| 0010 | Rights, privacy, and legal posture | Accepted |
| 0011 | No birth date in Phase 1 identity data | Accepted — supersedes the birth-date clause of 0006 and 0010 |
| 0012 | Contract publication pipeline and error envelope | Accepted — adopted by the owner-approved merge of PR #8 |
| 0013 | Non-enumerating auth responses and reset-token separation | Accepted — adopted by the owner-approved merge of PR #8 |
| 0014 | Auth model: asymmetric signing, JWKS rotation, device-bound refresh | Accepted — adopted by the owner-approved merge of PR #11 |
| 0015 | Row-level security as defense in depth | Accepted — adopted by the owner-approved merge of PR #11; supersedes the RLS clause of 0005 |
| 0016 | Database roles and the forward-only migration pipeline | Accepted — adopted by the owner-approved merge of PR #11 |
| 0017 | Rate limiting, store choice, and login-abuse resistance | Accepted — adopted by the owner-approved merge of PR #14 (`2b4d5d5`); implemented in `f506570` |
| 0018 | Entitlement derivation, ledger ordering, and the audited admin append path | Accepted — merged as `4608385` via PR #18 |
| 0019 | Staging environment, deployment, and ingress | Accepted — merged as `4d1fe3a` via PR #20 |
| 0020 | Backup and restore implementation | Accepted — merged as `fee7e27` via PR #22 |
| 0021 | Monitoring, structured logs, and email alerting | Accepted — merged as `eebc7bf` via PR #24 |
| 0022 | Authenticated API rate limiting and sealed outbox parameters | Accepted — merged as `3c8efe3` via PR #27 |
| 0023 | Multi-provider transactional email with ordered failover | Accepted — owner-ratified 2026-12-11; merged via PR #33 |
| 0024 | Admin dashboard surface — gate, two owners, two-step sign-in, session and step-up | Accepted — D1 approved and Increment 6 opened by the owner 2026-12-15 |
| 0025 | Gate-bound owner self-enrolment | Accepted — owner-approved task 3 first half, 2026-12-15; supersedes the CLI-generated credential clause of 0024 §2 |
| 0026 | Step-up elevation window for routine section mutations | Accepted — owner ruling 2026-12-15; amends 0024 §5 |
| 0027 | Subscription upgrades, plan association, and access expiry | Accepted — owner ruling 2026-12-18 |
| 0028 | Dashboard correction round: pending KPI, denied audit outcome, wide layout, date/numeral system | Accepted — owner assignment 2026-12-18 |
| 0029 | App-config update gate runtime and contract reconciliation | Accepted — owner assignment 2026-12-19 |
| 0030 | Student device registry, three-device cap, and the scoped device-management session | Accepted — owner assignment 2026-12-19 |
| 0031 | Student profile update and consent read-back | Accepted — owner assignment 2026-12-19 (B2b) |
| 0032 | Student catalog read API, bilingual course titles, and lesson publication metadata | Accepted — owner assignment 2026-12-19 (B3) |
| 0033 | Student entitlement read enrichment, history, and subscription quote | Accepted — owner assignment 2026-12-19 (B4) |
| 0034 | B1–B4 hardening increment: deterministic consent, bounded limiter debt, active device session, slug bound, nullable contract references | Accepted — owner assignment 2026-12-19 (hardening) |
| 0035 | Student Android app shell: Expo/React Native stack, single-sourced tokens, live direction switching, opaque-first scoop bar, derived device identity, app glass addendum | Accepted — owner assignment 2026-12-19 (A1) |
| 0036 | A1 hardening: fail-closed consent and release base URL, hardware back map, session generation, adopted scoop geometry | Accepted — owner assignment 2026-12-20 (A1 hardening) |
| 0037 | A1 final fix: boot splash on font error, consent landing/staleness, session store ordering, request retry identity, OTP cap, history dedupe, worker test runner, loopback guard | Accepted — owner assignment 2026-12-20 (A1 final fix, PR #90) |
| 0038 | First internal release: ungated staging API hostname, truthful consent-requirements contract, controlled-host release signing, three-way identical publication | Accepted — owner assignment 2026-12-20 (first internal release) |
| 0039 | First-impression polish: icon contrast/safe zone, launch motion, system theme, phone language, welcome composition, two-line wordmark, trial seed, developer credit, release 2 | Accepted — owner assignment 2026-12-20 (first-impression polish) |
| 0040 | Launch handoff and first-frame preferences: boot gate before the first React frame, safe v1→v2 migration, centred arch geometry, content-only fade, status bar/window background, und/empty language fallback, pixel-sampled asset tests | Accepted — owner assignment 2026-12-20 (Layer 1 launch and preferences) |
| 0041 | Auth-family composition, logical-start text scope, and font retry: scoped locale fall-through, plugin execution test, explicit font retry, one auth shell with integrated back, centred 6/12/24 rhythm, keyboard lift, truthful disabled primaries, raw terms version removed from student faces | Accepted — owner assignment 2026-12-20 (Layer 2 auth composition) |
| 0042 | Layer 3 review repair, atomic marker-aware trial seed, and internal release 3: measured centre-exact auth frame, direction guard, animated IME lift with focus reveal, brand shrink chain, font-retry single flight, one-transaction seed, record correction, release 3 | Accepted — owner assignment 2026-12-20 (Layer 3) |

Template:

```markdown
# ADR-NNNN: Title

**Status:** Proposed | Accepted | Superseded by ADR-NNNN
**Date:** YYYY-MM-DD
**Deciders:** Ahmed (Lead Architect), Hermes

## Context
## Decision
## Alternatives rejected
## Consequences
## Evidence
```
