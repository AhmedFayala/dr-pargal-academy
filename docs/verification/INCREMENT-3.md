# Verification receipt — Increment 3 database, roles, migrations

**Date/time:** 2026-12-10 16:40 UTC / 18:40 Africa/Cairo
**Model / provider:** deepseek-ai/DeepSeek-V4.1-Flash-1017 / custom
**Hermes:** v0.23.1+2.g08191ce (2026.9.24)
**Host:** MyAi (Ubuntu 26.04.1 LTS, kernel 7.0.0-43, 8 vCPU, 15,430 MiB)
**Git branch / code commit:** `feat/phase1-increment3-database` / `e829522a2ed573a45eeae871b97abeb1a01c5d3e`
**Pull request:** https://github.com/AhmedFayala/dr-pargal-academy/pull/11
**Merge commit:** `35fdcb9cb8d9a70638c4b9d8ffd1c7033b0ee5b9` (squash, 2026-12-10T17:27:36Z; owner-written approval recorded in PR #11)
**Environment:** local disposable PostgreSQL 18.7 container on `127.0.0.1:55432`; no staging or production deployment exists

## Claim ledger

| Claim | Grade | Evidence |
|---|---|---|
| The cold start read AGENTS, STATE, SESSION-HANDOFF, ADR index and ran `verify-state.sh` | VERIFIED-OBS | `verify-state: PASS`, SHA `c8578f2`, dirty files 0 |
| Graphify was stale at `e31a5a07`; rebuilt at `c8578f2` before code | VERIFIED-OBS | `GRAPH_REPORT.md` "Built from commit: c8578f2b"; 885 nodes / 1,246 edges |
| 14 tables, 1 view, 3 migrations are created from zero | VERIFIED-OBS | `database.test.ts`; `database-audit-increment-3.txt` |
| Re-running the migration job applies nothing and exits 0 | VERIFIED-OBS | test assertion; `{"applied":3}` both runs |
| Four roles exist, none superuser/createdb/createrole/bypassrls | VERIFIED-OBS | `database-audit-increment-3.txt` |
| Every user-subject table has RLS and at least one policy | VERIFIED-OBS | audit query `unprotected_user_data_tables=0`; 7 tables |
| User A cannot read, insert as, update, or delete user B | VERIFIED-OBS | 21 DB tests, denial matrix |
| Append-only ledger rejects UPDATE/DELETE for app and owner | VERIFIED-OBS | `42501` for app; `23001` trigger for owner |
| No birth-date column exists in the schema | VERIFIED-OBS | information_schema test; repository guard |
| Five hot queries use indexes | VERIFIED-OBS | `explain-increment-3.txt`, five Index Scan plans |
| Five hottest queries are representative | INFERRED | Selected from the Increment 4–5 read paths: login, access check, list page, outbox claim, playback resume |
| SBOM is generated and archived with a digest in CI | VERIFIED-OBS | Trivy 0.76.1, 330 components; CI artifact `dpa-sbom` sha256 `110f87e7…`; local sha256 `20e62757…` |
| Full git history has no secret pattern | VERIFIED-OBS | gitleaks 27 commits, 2.84 MB, no leaks; only `.env.example` filename |
| CI is green on the PR head | VERIFIED-OBS | PR #11 head `ce810be`; verify, security, analyze, CodeQL all pass; run 48596243105 / 48596243261 / 48596243130 |
| Production or staging behaviour | NOT APPLICABLE | No deployment exists |

## Commands run

```bash
bash scripts/verify-state.sh
pnpm graph:build
graphify query "<Increment 3 impact>" --budget 2000
pnpm check
DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm test
DPA_MIGRATION_DATABASE_URL=postgres://dpa_migrator@127.0.0.1:55432/dpa_dev pnpm --filter @dr-pargal/db db:migrate
DPA_EXPLAIN_ADMIN_URL=... node packages/db/dist/explain.js
gitleaks detect --source . --redact --verbose --exit-code 0
trivy fs --format cyclonedx --include-dev-deps --scanners vuln,license .
semgrep --config p/ci --timeout 120 --max-target-bytes 1000000 --error packages/db infra/postgres .github/workflows
trivy fs --scanners vuln,secret .
docker exec drpargal-dev-postgres-1 pg_dump -U dpa -d dpa_explain --schema-only --no-owner --restrict-key=<fixed>
```

## Results

| Check | Expected | Observed | Pass |
|---|---|---|---|
| `pnpm check` | exit 0 | exit 0; 14 turbo tasks successful | yes |
| Apply-from-zero | 14 tables, view, 3 migrations | 14 / 1 / 3 | yes |
| Migration re-run | no-op | 3 applied, no error, count unchanged | yes |
| Roles | 4, least privilege | 4; `rolsuper=false`, `rolbypassrls=false` for all | yes |
| RLS audit | 0 unprotected user-data tables | 0; 7 tables, 18 policies | yes |
| Denial matrix | A blocked from B in every protected table | read/insert/update/delete all denied or 0 rows | yes |
| Append-only ledger | app UPDATE/DELETE denied; owner trigger blocks | `42501` and `23001` | yes |
| No birth date | 0 columns | 0 columns; guard passes | yes |
| EXPLAIN | 5 index plans | 5 Index Scan plans, max 0.200 ms | yes |
| DB tests | all pass | 21/21 | yes |
| Full suite | all pass | 100/100 across 13 files | yes |
| Gitleaks | no leaks | 27 commits, no leaks | yes |
| Trivy runtime | no HIGH/CRITICAL, no secrets | 0 vulnerabilities, 0 secrets | yes |
| Trivy dev deps | report | 1 MEDIUM, esbuild 0.18.20 dev server, accepted | recorded |
| Semgrep | no blocking findings | 29 rules / 21 files / 0 findings | yes |
| SBOM | generated with digest | 330 components; local sha256 `20e62757…`; CI sha256 `110f87e7…` | yes |
| CI checks | green | verify, security, analyze, CodeQL pass on `ce810be` | yes |

## Counts reconciled

| Count | Rows | Total |
|---|---|---|
| Tables | 14 public tables | 14 |
| Views | `entitlement_access` | 1 |
| Migrations | 0000, 0001, 0002 | 3 |
| Roles | owner, migrator, app, readonly | 4 |
| RLS-enabled user-subject tables | 7 | 7 |
| RLS policies | users 3 + consent 2 + guardian 3 + entitlement 3 + orders 2 + sessions 3 + playback 2 | 18 |
| Indexes in `pg_indexes` (includes PK/unique) | 44 | 44 |
| Explicit `CREATE INDEX` statements | 31 | 31 |
| Database tests | passed | 21 |
| Full test suite | 79 non-DB + 21 DB | 100 |
| Test files | 13 | 13 |

## Artifacts and digests

| Artifact | Path | SHA-256 |
|---|---|---|
| Migration 0000 | `packages/db/migrations/0000_plain_carmella_unuscione.sql` | `924c5fa73b7418044162980174e15c7b37d06e62946351341f1914c3935687ba` |
| Migration 0001 | `packages/db/migrations/0001_app_functions.sql` | `2b0a74e99a0615f735a33d78dadb78d404ec5929930c82c9a1800fb2fdc7177b` |
| Migration 0002 | `packages/db/migrations/0002_grants_and_rls.sql` | `afc3b06ca04265e208d9d0edb9b6f1c79779466d325d4a170d04750e18731625` |
| Migration journal | `packages/db/migrations/meta/_journal.json` | `55b90709daddc1b31c10ac8518e79ba9bba46a6953486b00cf3798e80185d5bc` |
| Schema dump | `dpa_explain` via `pg_dump --schema-only` | `4f22b1576215b7198572103ab8ab46a6e9fe65c23aef690c38ca4a74881f9a36` |
| EXPLAIN evidence | `docs/verification/explain-increment-3.txt` | `972066e2c541b599939b144681dd4f11e914ee4ef55d0eecdf946d4aefdd3c12` |
| Database audit | `docs/verification/database-audit-increment-3.txt` | `75e145566e4890d9d3a3835e0206472ad2a137428aac486e97e8c6355c84d33e` |
| Secret-history scan | `docs/verification/gitleaks-increment-3.txt` | `53559984caaf4c0ef959e7439fefd84d2aff29d3014e309530d6bd427dd727ef` |
| SBOM (local artifact, not committed) | `dpa-sbom.cdx.json` | `20e62757fd7abf01dccf2a08beb0527360de6c8adf2289c51d2d06800d9f55ad` |
| SBOM (CI artifact `dpa-sbom`, 16,210 bytes, expires 2027-01-09) | `dpa-sbom.cdx.json` | `110f87e7e4902736d647258b2d2289680801507e9fa48b1dfcabcc8fb9710720` |

The applied migration hashes in `drizzle.__drizzle_migrations` equal the file hashes above, so the journal, the files, and the database agree.

## EXPLAIN summary

| Query | Access path | Execution |
|---|---|---|
| Q1 login lookup | `Index Scan using users_email_uq` | 0.052 ms |
| Q2 entitlement access | `Index Scan using entitlement_events_user_course_time_idx` | 0.200 ms |
| Q3 entitlement list, 21 rows | `Index Scan using entitlement_events_user_time_idx`, no sort | 0.070 ms |
| Q4 outbox claim | `Index Scan using email_outbox_pending_idx` | 0.091 ms |
| Q5 playback resume | `Index Scan using playback_sessions_user_course_time_idx` | 0.063 ms |

Seeded volume: 20,000 users, 200 courses, 100,000 ledger events, 50,000 playback sessions, 5,000 outbox rows, plus 100 target-user rows per hot table. Full plans in the artifact.

## Not verified

- No staging or production deployment; no production database exists.
- Restore and rollback drills are Increment 8; the rollback path is documented, not exercised.
- Auth implementation (JWKS endpoint, key loading, skew, device binding, admin cookie) is Increment 4.
- Email worker retry loop, jitter execution, and dead-letter transition are Increment 4.
- Admin cross-user grant/refund path is Increment 6; it does not exist yet.
- RLS under concurrent load is not measured; the denial matrix is single-session.
- Schema digest reproducibility is limited to the same `pg_dump` major version and fixed restrict key.
- SBOM digest includes generator UUIDs; it identifies the artifact, not a reproducible byte stream.
- Physical Android device and Strix static review remain blocked, unchanged from Increment 2.

## Open risks

- **esbuild dev-only MEDIUM** `GHSA-67mh-4wv8-2f99` (0.18.20 via drizzle-kit). No dev server is exposed; accepted for the dev toolchain. Revisit when drizzle-kit moves off the legacy esbuild loader.
- **Outbox breadth:** `dpa_app` can read all outbox rows because the same role runs the worker. No API route exposes the table; a dedicated worker role is the follow-up if the worker gains its own deployment.
- **Session context:** Increment 4 must set `app.user_id` per request and clear it in `finally`; a stale pooled connection would serve the previous user. This is an acceptance criterion, not an assumption.
- **No migration drift check** beyond re-running generate manually; if schema churn grows, add a CI drift step.
- **RLS no-FORCE choice:** the migrator owns tables and bypasses RLS. The credential is not available to the API; the boundary is documented in ADR-0015.

## Next action

Owner review of PR #11. Increment 4 (auth) starts only after owner approval and merge.
