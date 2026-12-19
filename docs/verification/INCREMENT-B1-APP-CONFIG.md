# Increment B1 — app config and update-gate runtime

**Date/time:** 2026-12-19 (Africa/Cairo)
**Assignment:** student Android app programme — S0 then B1, nothing beyond.
**Starting main:** `64f2d9c4bc35cca7292153e59654a18a11dc7f9a`
**Starting staging:** tag `staging-2026.12.18.4` → `9516a5f4b9bd1e015c65136ad3c1793f7c53ee15`
**Branch:** `feat/b1-app-config-gate`

## 1. Partner checkpoint — recorded before any product code

### 1.1 S0 measurement method — agree, with conditions; S0 is blocked

Agements:

- The proof is a scratch harness on a **physical low-end device**; no emulator or
  host/software-raster number may stand in for device evidence. The D1 glass cost
  (33.2 ms p95 glass vs 16.7 ms opaque at 1024 px) was a desktop software-raster
  measurement (`docs/design/D1-DESIGN-SYSTEM-2026-12-12.md`) and is not a phone
  measurement.
- Per mode, run the 320 ms bottom-bar travel **interleaved** opaque/glass, at least
  five runs each, on a 60 Hz target, and read frame timestamps from the platform
  (`dumpsys gfxinfo <pkg> framestats` or a Perfetto trace), never screenshots.
  Record p50/p95/p99 frame time, surfaces >33.3 ms, worst frame, thermal status and
  battery state per run, plus device model, Android API, SoC, RAM class, refresh rate.
- The other four probes are independent receipts: AES-128 key fetch through the
  player with the authenticated header, `FLAG_SECURE` + watermark capture attempt,
  background pause with PiP off, and a signed-bundle apply/rollback dry run using a
  scratch signing key (never the APK key, never product code).

Objection recorded:

- One low-end model is one data point; a pass opens the gate on that device class
  only. The runtime per-device predicate below is still required so an unmeasured
  low-end phone stays opaque.

### 1.2 Opaque-first gate thresholds — agree with opaque-first; propose the numbers

The owner's ruling (opaque first; real glass only after a measured low-end device
gate) leaves the numeric trigger implicit. Proposed and applied as the gate:

Glass is enabled only when **all** hold:

1. API ≥ 31 (`RenderEffect` available).
2. `ActivityManager.isLowRamDevice() == false`.
3. Battery saver off and the app's "reduce transparency" setting off.
4. On the measured 320 ms travel: p95 ≤ 16.7 ms, p99 ≤ 33 ms, at most 2 frames
   > 33.3 ms per run, no frame > 50 ms, in 5 of 5 repeated runs, with thermal
   status none/light.
5. Contrast remains within the D1 glass pairs (worst text 5.33:1 light / 6.01:1 dark)
   and no text sits on `track` or a primary control.

Rejected alternatives: "no worse than opaque" alone (an opaque baseline can jank for
unrelated reasons and let glass pass); average FPS (hides jank — D1 uses percentiles
and jank counts); a fixed device allowlist (ages badly and cannot measure the long
tail).

### 1.3 B1 contract shape — agree with scope; four points settled

Agreed: `GET /v1/app/config` reads one **latest active release row** from
`app_releases` by `max(version_code)` for `platform = 'android'`, exposes the
minimum, latest, essential, APK URL and SHA-256 truth, adds maintenance, message
and release notes, reconciles names with spec 0001, regenerates the contract
artifacts. No bundle mechanism, no admin UI, no other endpoint.

Settled points (evidence in `packages/contracts/src/app-config.ts`,
`docs/specs/0001-update-system.md`, `packages/db/migrations/0000…:8-27`):

1. **`essential` is operative, not decorative.** The latest active row's
   `essential` flag is returned, and `updateRequired` is true when
   `current < minVersionCode` **or** (`essential` and `current < latestVersionCode`);
   `updateAvailable` is `current < latestVersionCode` and not required. Otherwise
   an essential release above the floor would silently be a normal Update/Later
   popup and the column would be dead data. Rejected: descriptive-only flag.
2. **`message` is localized**: `null` or `{ "ar": string, "en": string }` (1–500
   each), returned only while `maintenance` is true. A single-language server string
   was rejected: the app is bilingual by owner ruling and one half of students
   would get an untranslated notice.
3. **Names follow spec 0001**: `downloadUrl` → `apkUrl`; add `releaseNotesUrl`
   (nullable, new nullable `app_releases.release_notes_url`, migration `0012`),
   top-level `maintenance: boolean` and `message`. The `versionGate` nesting stays
   (it groups the release truth; no consumer exists to justify flattening — KI-21).
   Rejected: deriving a notes URL from `versionName` (would invent a page that
   does not exist).
4. **Truth sources for the existing contract fields**: `maintenance`/`message` read
   `app_config` key `maintenance` (`{"enabled": boolean, "message": ...}`; absent
   row = off; a malformed row fails loudly as 500); `consent` reads the current
   effective `terms` policy from `consent_policies` and is **nullable** (staging
   carries 0 consent policies today; the update gate must not break on legal copy);
   `features.minorsEnabled` stays `false` per the owner ruling (guardian seam
   disabled).

Error and limit semantics: 200 with the gate; `400 VALIDATION_ERROR` (strict query:
`versionCode` 1..2,100,000,000 and `platform=android`); `404 NOT_FOUND` when no
active release exists (the app treats it like an unavailable config and keeps its
cached config); `429 RATE_LIMITED` through the shared 400/s bucket and a dedicated
per-IP GCRA policy `appConfigIp` (600/min, burst 300); `500 INTERNAL_ERROR`.
Spec 0001 is rewritten to this exact contract, including that the app sends only
`versionCode` and `platform` (not `versionName` or a device id: the endpoint is
unauthenticated and returns no student data).

## 2. S0 — blocked, no simulated evidence

The S0 device proof could not run. The receipt is in
`docs/verification/STUDENT-APP-S0.md`; nothing was simulated and no product code
was written for S0. B1 continued as the assignment directs.

## 3. B1 implementation

| Area | Change |
|---|---|
| Contract | `packages/contracts/src/app-config.ts`, `index.ts`, `operations.ts`, `contract.test.ts`; regenerated `openapi.v1.json` and `src/generated/openapi.ts` |
| Migration | `packages/db/migrations/0012_app_release_notes.sql` + `meta/_journal.json` (idx 12); `packages/db/src/schema.ts` (`release_notes_url` + `app_releases_notes_url_ck`); `database.test.ts` expects 13 migrations |
| API | `services/api/src/app-config/{gate,store,service,routes}.ts`; mounted in `app.ts` when the runtime exists; `appConfigIp` GCRA policy in `auth/params.ts` |
| Tests | `services/api/src/app-config/gate.test.ts` (6 pure), `app-config.test.ts` (14 database HTTP), contract tests (+2), database migration count |
| Docs | `docs/adr/0029-app-config-update-gate-runtime.md`, ADR index, rewritten `docs/specs/0001-update-system.md`, this record |

### 3.1 Contract changes

- `VersionGate`: `essential` added; `downloadUrl` renamed to `apkUrl`; `releaseNotesUrl`
  added (nullable URL).
- `AppConfigResponse`: top-level `maintenance: boolean`, `message: {ar,en} | null`,
  `consent` now nullable.
- `GET /v1/app/config` operation: `404 NOT_FOUND` and `429 RATE_LIMITED` documented.
- Regenerated with `pnpm contracts:generate`; `pnpm contracts:check` OK:
  - `packages/contracts/openapi.v1.json` sha256
    `f754d240b7e41ea0fb9bcd7bba7b7da52ba5dee3452a703cef72364220be661a`
  - `packages/contracts/src/generated/openapi.ts` sha256
    `81b544112ccba27c4a3d409e8abc17c425a8d8bd8b558d85abb1e0fe71c4e3c0`

### 3.2 TDD record (RED → GREEN)

| Step | RED observed | GREEN observed |
|---|---|---|
| Contract tests | 3 failed / 30 passed (`LocalizedMessageSchema` missing, fixture rejected) | 33 / 33 |
| Migration count | `applied` expected 13, got 12 | db 27 / 27 (13 migrations) |
| API behaviour | `src/app-config` 18 failed / 2 passed (the 2 assert already-true behaviour: root 404 and the https constraint) | 20 / 20 |

## 4. Verification — local gates

`TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check`
→ **exit 0, 19/19 tasks, `Cached: 0 cached`**, **423 tests / 50 files**:

| Package | Files / tests | Package | Files / tests |
|---|---|---|---|
| api | 17 / 182 | email | 4 / 34 |
| contracts | 1 / 33 | core | 5 / 32 |
| design-tokens | 3 / 15 | db | 1 / 27 |
| i18n | 1 / 11 | config | 1 / 12 |
| admin | 6 / 29 | worker | 6 / 24 |
| guards | 3 / 7 | contracts-gen | 2 / 17 |

Delta vs `staging-2026.12.18.4` (401 tests / 48 files): **+22 tests / +2 files** —
API +20 (6 gate + 14 HTTP), contracts +2 (reconciled fixture + naming/localized
message), files +2. Guards (naming, docs, staging, backup, monitor), build 12/12,
boundaries, typecheck 20/20, lint exit 0, contract check all passed inside the run.

An earlier `pnpm --filter @dr-pargal/api test` run failed only the known load-sensitive
KI-25 timing instrument; the file alone passed 7/7 and the forced full run above passed
182/182. No test or threshold was changed.

**Graphify (pre-change).** Existing graph `built_at_commit 25c41c9`; `64f2d9c` differs
only by `docs/verification/INCREMENT-6-DASHBOARD-CORRECTIONS.md` (no source path), so
topology is current under the staleness rule and no rebuild was run. `explain
AppConfigResponseSchema` → degree 4, all contract wiring (index re-export, operations,
contract test, contains) with **no service or route consumer**; `VersionGateSchema`
degree 2. Output kept in `/root/.hermes/cache/scratch/dpa-b1/graph-before.txt`.
The graph is not queried for SQL/config keys (AST-blind): route and key inventory came
from `grep -rn` as the skill requires.

## 5. Staging deploy and live probe (OBSERVED, 2026-12-19)

**Merge.** PR #75 squash → `b78ff864daa3b072498c436b4bcd884fc8a0bb85`
(`2026-12-19T13:59:37Z`). Checks on head `b9f5064100e4aa6d7ec69aa273b7f432416aff26`:
verify pass 1m30s, security pass 16s, analyze (actions) pass 43s, CodeQL pass 3s.
Merged with ruleset bypass recorded, under the owner's 2026-12-19 assignment
(protected paths carry ADR-0029 and the assignment).

**Pre-deploy backup** `/root/.hermes/backups/drpargal-b1-deploy-20261219T135945Z/`:
`dpa_stg-pre-0012.dump` sha256
`9c4a62bc1c373cac15f45846ccc0b9a51367ecd4410fd354cc5848d4a99bf972` (158,795 B,
374 TOC lines), `drpargal-stg.yml.before`, `admin-before/`. Database preimage:
app_releases 0, app_config 1, consent_policies 0, audit 102, 12 migrations.

**Deploy.** Annotated tag `staging-2026.12.19.1` → `b78ff86` (previous
`staging-2026.12.18.4` → `9516a5f`); `deploy-staging.sh` exit 0; receipt
`/srv/drpargal/staging/receipts/20261219T140055Z-staging-2026.12.19.1.json`
(deployed_at `2026-12-19T14:00:55Z`, health live 200 / ready 200); images api
`sha256:c2970056…`, worker `sha256:477c0c65…`, admin `sha256:9d0c3d81…`; static
index `c7d3bca8…`. Post-deploy: **13 migrations** applied, column
`release_notes_url text` and constraint `app_releases_notes_url_ck` present; units
active+enabled; `verify-state: PASS`; edge staging 302 / dashboard 302 (Access),
`pargal` 200 / `/admin` 404; tunnel config sha256 `e5620f01…` unchanged against the
pre-deploy copy; monitor run 16:02:02 EET: 9 signals, 0 open.

**Live probe by `versionCode`** (`/root/.hermes/cache/scratch/dpa-b1/live-probe.json`,
loopback `127.0.0.1:18080`, synthetic active release row only, removed in `finally`):
**14 / 14 cases passed.**

| Case | HTTP | Observed |
|---|---|---|
| no active release | 404 | `NOT_FOUND` |
| `versionCode=0` / `platform=ios` | 400 | `VALIDATION_ERROR` |
| v2 (below min 3) | 200 | `updateRequired: true, updateAvailable: false` |
| v3 / v4 (at min, below latest) | 200 | `false / true`, `essential: false`, `apkUrl`, `sha256`, `releaseNotesUrl` exact |
| v5 / v6 (at / above latest) | 200 | `false / false` |
| essential latest, v4 | 200 | `essential: true, updateRequired: true, updateAvailable: false` |
| essential latest, v5 | 200 | `false / false`, `essential: true` |
| draft v9 + revoked v8 present | 200 | latest stays 5 |
| maintenance on | 200 | `maintenance: true`, `message: {ar, en}` |
| maintenance off with stored message | 200 | `maintenance: false`, `message: null` |
| malformed maintenance row | 500 | `INTERNAL_ERROR` |

Cleanup restored the baseline exactly: app_releases 0, app_config 1,
consent_policies 0, audit 102, `appconfig:ip` buckets 0 (the trailing
cleanup-verification request created one bucket row which was deleted and
re-counted 0); after cleanup the endpoint answers 404 `NOT_FOUND`.

**Rollback.** `DPA_DEPLOY_PREVIOUS=staging-2026.12.19.1 bash
infra/scripts/deploy-staging.sh staging-2026.12.18.4`; migration 0012 is additive
so the previous API ignores the column; schema rollback drops
`app_releases_notes_url_ck` then `release_notes_url` (or restores the dump above).

**Graphify after merge.** Code-only rebuild on `b78ff86`: **3,734 nodes / 8,045
links / 205 communities** (previous graph `25c41c9`: 3,664 / 7,905 / 206; delta
+70 / +140 / −1); new `app-config` symbols present. The old graph inventory was
not copied before extraction, so a source-file inventory delta is not claimed.

## 6. Not verified

- S0 — all five physical-device receipts (blocked; see `STUDENT-APP-S0.md`).
- The Android client does not exist; no UI flow was exercised against the endpoint.
- The migration's schema rollback (drop constraint + column) was not drilled; the dump
  restore is the recorded rollback path for data.
- `GET /v1/app/config` through the Cloudflare Access edge was not probed with a
  service token; the probe ran on the loopback origin the tunnel targets.

## 7. Smallest next increment

**B2 — device registry, three-device cap, device list/revoke** (`services/api` migration,
atomic distinct-device cap at verify/login, `GET/DELETE /v1/devices`, fourth-device
management path, `DEVICE_LIMIT_REACHED` + i18n), or the S0 device proof as soon as a
low-end device is attached. B1 is deployed and live-probed first.

