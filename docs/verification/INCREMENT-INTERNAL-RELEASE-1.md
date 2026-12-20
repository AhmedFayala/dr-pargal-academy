# Internal release 1 — first signed student-app release (synthetic staging)

**Date:** 2026-12-20 (Africa/Cairo; 2026-12-19 UTC evening)
**Assignment:** owner 2026-12-20 first internal release, end to end: staging API door, truthful
consent-requirements contract, controlled-host release signing, three identical copies, update-gate
truth, dashboard gate proven closed, synthetic account cleaned to zero, full suite reconciled.
**Starting `main`:** `6c74eb05e9f78164004d871afda853f1e040cd35` (A1 final fix, PR #90), clean tree.
**Staging start:** `staging-2026.12.19.6` → `23a0d61fe62b2d756d2c8179efae4495028a2167`.
**Branches / PRs:** `feat/internal-release-1`, PR #91 (commits `d4be64e`, `da057a8`; squash
`10d0a22c195a49a0808a532bc8dfccec2e4845d0`); brand-site `fix/download-site-internal-release`,
PR #35 (commits `430ff06`, `b5810fd`; squash `15339b3`).
**Staging end:** annotated tag `staging-2026.12.20.1` → `10d0a22`; receipt
`/srv/drpargal/staging/receipts/20261219T233921Z-staging-2026.12.20.1.json`.

## 1. Ground truth and partner checkpoint (recorded before the first write)

| Fact | Grade | Evidence |
|---|---|---|
| `main` = `6c74eb05…`, clean tree; 686 tests / 89 files on forced `pnpm check` (20/20, cached 0) | OBSERVED | `/root/.hermes/cache/scratch/dpa-release/baseline-check.log`; per-package Test Files/Tests lines |
| Staging tag `staging-2026.12.19.6` → `23a0d61`; health 200/200 | OBSERVED | `bash scripts/verify-state.sh` output at session start; `/srv/drpargal/staging/current` |
| Graphify queried before edits; graph `built_at_commit 6565ba5` differs from HEAD by docs-only paths, so topology current | OBSERVED | `git diff --name-only 6565ba5..HEAD`; pre-change queries saved at `/root/.hermes/cache/scratch/dpa-release/graph-before/queries.txt` (truncated BFS locate aid; literals read from files) |
| Keystore decrypts with `DPA_KEYSTORE_ENC_PASSPHRASE`, opens with `DPA_KEYSTORE_PASSPHRASE`, alias `drpargal`, certificate SHA-256 matches the Phase-0 record | OBSERVED | in-process probe: keytool output fingerprint `B0:42:FD:…:89:01`; probe dir removed |
| Existing Access applications: dashboard `91500ada…` and staging `ec6539a1…` each 1 policy; `staging-api.ahmedsaleh.pro` absent from DNS and Access | OBSERVED | Cloudflare API snapshot `/root/.hermes/backups/drpargal-release-deploy-20261219T233739Z/access-apps-before.json`, `dns-before.json` |
| Brand site download page still queried legacy `pro.drbergel.academy` through the separate site API | OBSERVED | live `/v1/updates/manifest?packageId=pro.drbergel.academy` response; brand-site repository `apps/web/src/api.ts` |

Partner checkpoint decisions (ADR-0038): `staging-api.ahmedsaleh.pro` no Access app with an origin
API-only route; consent contract allows the truthful empty list and server parses its response,
mobile drops the lenient schema, synthetic staging policy seeded; arm64-v8a single-ABI release with
R8/resource shrink/bundle compression, external-env signing plugin with fail-closed release guard;
one artifact copied byte-for-byte to server, GitHub prerelease, and site; ephemeral decrypted
keystore removed after signing. Recorded risk: STATE still marks the two owner **offline** key
copies pending owner action; the assignment authorized using the existing Phase-0 key and no
custody file was modified.

## 2. Code and infrastructure changes (PR #91, `10d0a22`)

| Area | Change | Evidence |
|---|---|---|
| Consent schema | `ConsentRequirementsResponseSchema.items` accepts empty (max 10 kept) | `packages/contracts/src/consent.ts:37-44`; OpenAPI minItems removed; digest `dfeff9e4dec68accc6503ca35c0f52c1021b732217ae3f97ea4bdde0d0abfea1`; client digest unchanged `aa1cfcbd…` |
| Consent route | Server parses its own response through the contract schema (drift → 500) | `services/api/src/auth/routes.ts:386-391`; new `services/api/src/auth/consent-requirements-contract.test.ts` (2 tests: empty list; newest effective policy) |
| Mobile client | Lenient schema deleted; `ConsentRequirementsResponseSchema` used directly | `apps/mobile/src/api/client.ts`; `client.test.ts` rejects malformed items and extra fields |
| App API host | `staging-api.ahmedsaleh.pro` in tunnel ingress and Caddy; Caddy route allows only `/v1/*` and `/health/*`, refuses `/v1/admin`, `/v1/admin/*`, dashboard paths and every other path with 404; no Access app; provision script refuses an existing Access app on the hostname | `infra/compose/Caddyfile`, `infra/scripts/provision-staging-ingress.py`, `scripts/staging-guard.sh` (5 new checks); Caddyfile `caddy validate` exit 0 |
| Release signing | Tracked Expo config plugin rewrites generated release signing to external env (`DPA_RELEASE_KEYSTORE_PATH/PASSWORD/ALIAS/KEY_PASSWORD/TYPE`) and throws for any release task without them; no debug fallback; sets bundle compression, resource shrink, R8 minify; build script refuses CI | `apps/mobile/plugins/with-release-signing.js`, `apps/mobile/app.config.ts`, `apps/mobile/scripts/build-release.sh`, `tools/guards/src/release-signing.test.ts` (4 tests) |
| Staging data helpers | Clearly-marked synthetic consent policy seed/remove; validated app_releases upsert | `infra/scripts/seed-staging-consent.py`, `infra/scripts/register-app-release.py` |
| Docs | ADR-0038, spec 0015, architecture diagram note, ADR index | `docs/adr/0038-internal-release.md`, `docs/specs/0015-internal-release.md`, `docs/architecture/diagrams/internal-release-2026-12-20.md` |

Brand site PR #35 (`15339b3`): `PACKAGE_ID = 'pro.ahmedsaleh.drpargal'` so the download page's
manifest and history query the current student app; CI browser fixture (`e2e/site.spec.ts`,
`.github/workflows/ci.yml`) updated to the same package; legacy package rows untouched.

## 3. Gates, tests and contract reconciliation

- **Forced check (merged main `10d0a22`):** `TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check` exit 0, **20/20 tasks, cached 0**, **693 tests / 91 files**.
- **Count reconciliation:** baseline 686 / 89 → 693 / 91 (**+7 tests, +2 files**):

| Package | Baseline tests/files | Final tests/files | Delta |
|---|---|---|---|
| api | 234 / 22 | 236 / 23 | +2 / +1 (new consent contract test) |
| contracts | 47 / 1 | 48 / 1 | +1 / 0 |
| guards | 7 / 3 | 11 / 4 | +4 / +1 (new release-signing test) |
| mobile | 184 / 34 | 184 / 34 | 0 (lenient-schema test edited, +1 assertion) |
| admin 29/6, config 12/1, contracts-gen 22/2, core 32/5, db 43/3, design-tokens 15/3, email 34/4, i18n 14/1, worker 13/4 | unchanged | unchanged | 0 |
| **Total** | **686 / 89** | **693 / 91** | **+7 / +2** |

- `git ls-files` test count at `10d0a22`: **91 files** (admin 6, mobile 34, api 23, core 5, db 3,
  email 4, guards 4, worker 4, design-tokens 3, contracts-gen 2, config/contracts/i18n 1 each).
- Typecheck, lint, dependency boundaries, guards, docs-check, naming, staging-guard all green;
  `scripts/verify-state.sh` PASS.
- **Contracts:** OpenAPI `dfeff9e4dec68accc6503ca35c0f52c1021b732217ae3f97ea4bdde0d0abfea1`
  (was `e96bb757…`; minItems removed); generated client `aa1cfcbda7bdea5d0c870ad5feb31feeb79e07c82819e2a066ef4656b926ad99` unchanged.
- **Graphify:** code-only extract + cluster after merge at `10d0a22`: **4,611 nodes / 10,950
  links / 246 communities** (before at `6565ba5`: 4,578 / 10,881 / 240), 409/409 tracked code
  files modeled; changed-file delta includes the plugin, scripts and new tests; CSS blind spot
  unchanged (the extractor reported `tokens.css` as sensitive-skip, 61 unclassified non-code files).
- **PR #91 checks** on head `da057a8`: verify pass 1m44s, security pass 16s, analyze (actions)
  pass 41s, CodeQL pass 2s; owner assignment recorded, admin merge + ruleset bypass documented in
  the PR. **PR #35:** integration suite (with Playwright browser gate) pass, SAST/secret scan pass,
  image CVE gate pass; static/mobile jobs fail only on **pre-existing dependency-audit advisories**
  (ws high on main; cross-spawn/minimatch/node-forge/terser in mobile; Dependabot PRs #27–#34 open)
  after build/typecheck/tests succeed — no dependency or audit finding changed by PR #35.

## 4. Staging deployment, ingress and gate probes

**Pre-deploy backup** `/root/.hermes/backups/drpargal-release-deploy-20261219T233739Z/`:
`dpa_stg-pre-release.dump` (163,554 B) sha256
`fdfe948944d806928864147cce49eab9bbc37ac895f2407008e4560d9471502c`, `admin-before/`,
`drpargal-stg.yml.before` sha256 `e5620f01…`, `access-apps-before.json`, `dns-before.json`.
Preimage: 16 migrations, 28 tables, users 15, consent_policies 0, app_releases 0, audit 102, outbox 1.

**Deploy.** Annotated tag `staging-2026.12.20.1` → `10d0a22`; deploy-staging.sh exit 0; receipt
`20261219T233921Z-staging-2026.12.20.1.json` (health live 200 / ready 200); images api
`sha256:f1a38173…`, worker `sha256:6cd1c5d9…`, admin `sha256:855acfed…`; static index
`b8f9d639…`. No migration ran (16 applied, 28 tables).

**Ingress.** `provision-staging-ingress.py` exit 0: DNS CNAME
`staging-api.ahmedsaleh.pro` → `23306e9b-….cfargotunnel.com` (proxied, id `42397eaa…`); tunnel
config sha `dd4a7c92…` (backup sha `e5620f01…`, mode 0600); `cloudflared ingress validate` OK;
rolling connector swap (4 swap connections → restart permanent → 4 connections, swap stopped);
one process `cloudflared --config /etc/cloudflared/drpargal-stg.yml tunnel run` pid 3799956;
Cloudflare reports tunnel `healthy`, 4 connections. Access apps before/after identical (ids,
domains, 1 policy each, preflight flags, AUDs); no Access app on `staging-api.ahmedsaleh.pro`.

**Gate probes** (`/root/.hermes/cache/scratch/dpa-release/gate-probe.txt`):

| Probe | Result |
|---|---|
| `https://staging-api.ahmedsaleh.pro/health/live` | **200** `{"status":"ok","service":"api","contractVersion":"v1"}` |
| `https://staging-api.ahmedsaleh.pro/v1/consent/requirements` | **200** `{"items":[]}` before seed; synthetic item after seed |
| `https://staging-api.ahmedsaleh.pro/` and `/assets/index-Ds9sh8Lz.js` | **404** (no dashboard HTML/static) |
| `https://staging-api.ahmedsaleh.pro/v1/admin/overview`, `/v1/admin`, `/v1/admin%2Foverview`, `/%2Fv1/admin/overview`, `/v1/ADMIN/overview` | **404** at Caddy |
| `https://staging-api.ahmedsaleh.pro/v1/admin/%2e%2e/overview` | **404** JSON `NOT_FOUND` (API) |
| loopback origin with `Host: staging-api.ahmedsaleh.pro` for `/`, `/assets/*`, `/v1/admin*` | **404**; `/health/live`, `/v1/consent/requirements` 200 |
| `https://staging.ahmedsaleh.pro/health/live` | **302** → Cloudflare Access login |
| `https://dashboard.ahmedsaleh.pro/` | **302** → Cloudflare Access login |
| loopback `Host: dashboard.ahmedsaleh.pro /` | **200** 1423 B (dashboard SPA still served on its own host) |
| loopback `Host: dashboard.ahmedsaleh.pro /v1/admin/overview` | **403** `GATE_REQUIRED` (in-process Access-JWT gate unchanged) |

## 5. Synthetic consent policy and release-table truth

`seed-staging-consent.py seed` → 2 rows, version `2026-12-20-v1`, locale `ar`,
terms hash `7ad1d2de5bca0027fa0087965d4ff6ca80b3eadf63d51f373113655f474b1c28`,
privacy hash `c4ca3b70c8a33a7cfe4c24b2d69e2814f50593c1ee8b778eaced62c33415dd7e`, both SHA-256 of
literal `[SYNTHETIC STAGING POLICY — NOT LEGAL TEXT — INTERNAL RELEASE 2026-12-20-v1]` bodies.
Live `GET /v1/consent/requirements` (edge): 200, one `terms_privacy` item with that version/hash
and valid `effectiveAt` (`2026-12-19T23:39:46.462Z`).

`register-app-release.py` inserted active row id `01a290b1-754d-705a-acc2-a227c39a3939`:
`android / 1 / 1.0.0 / min 1 / essential false / active`, `apkUrl
https://pargal.ahmedsaleh.pro/downloads/dr-pargal-academy-1.0.0.apk`, `sha256 93dc3c4c…`,
`releaseNotesUrl NULL`. Live `GET /v1/app/config?versionCode=1&platform=android` on the app
hostname: `minVersionCode 1`, `latestVersionCode 1`, `latestVersionName 1.0.0`, `essential false`,
`updateRequired false`, `updateAvailable false`, exact `apkUrl`/`sha256`, `maintenance false`,
`consent` mirroring the synthetic policy (`2026-12-20-v1`, terms hash).

## 6. Release build, signing and APK inspection

- **Build:** `apps/mobile/scripts/build-release.sh arm64-v8a` on `myai` (NODE_ENV=production,
  `EXPO_PUBLIC_API_BASE_URL=https://staging-api.ahmedsaleh.pro`, `NODE_PATH` pnpm root); expo
  prebuild regenerated the Android tree with the signing plugin; Gradle 9.4.1 release build
  `BUILD SUCCESSFUL in 2m 32s`; R8 minify, resource shrinking, bundle compression, PNG crunch.
- **Published artifact:** `/srv/drpargal/releases/dr-pargal-academy-1.0.0.apk`,
  **25,831,144 bytes**, SHA-256 **`93dc3c4cd9e8c98d21b5d5e17ae524ebe31a7583d2cdd886f9c60eedbb3b377a`**.
- **Signature (`apksigner verify --verbose --print-certs`):** Verifies (APK Signature Scheme v2),
  1 signer, RSA 4096, DN `C=EG, ST=Alexandria, L=Alexandria, O=Dr. Pargal Academy, OU=Mobile,
  CN=Dr. Pargal Academy`, certificate SHA-256
  `b042fdddd202e71fbb8dda96add3f995b60684cf20f9b14fcf6ba1bbafdb8901` = Phase-0 fingerprint
  `B0:42:FD:DD:D2:02:E7:1F:BB:8D:DA:96:AD:D3:F9:95:B6:06:84:CF:20:F9:B1:4F:CF:6B:A1:BB:AF:DB:89:01`.
- **Badging:** `pro.ahmedsaleh.drpargal` versionCode `1`, versionName `1.0.0`, minSdk 24,
  targetSdk 36, `native-code: 'arm64-v8a'` only.
- **Permissions (`aapt2 dump permissions` and merged release manifest):**
  `android.permission.INTERNET` + `pro.ahmedsaleh.drpargal.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`
  (AndroidX self-defined signature permission, no runtime capability); no cleartext flag; no
  blocked permission re-added.
- **Embedded API address:** `assets/app.config` `extra.apiBaseUrl =
  https://staging-api.ahmedsaleh.pro`; the same URL is present in `assets/index.android.bundle`
  strings.
- **Custody:** `.p12.enc` and `signing.env` unchanged (mtime 2026-12-10; keystore sha256
  `c46fa866…` matches K4, mode 0600); ephemeral decrypted keystore was 0700/0600 in scratch and
  was overwritten/removed in `finally` (`ephemeralKeystoreRemoved: true`); no secret in argv,
  logs, repo, or chat. No `dpa-release-sign-*` dirs remain.
- **Non-published emulator proof build:** same source/config/Phase-0 signing for `x86_64`,
  26,456,458 bytes, sha256 `3f27ae176b1fd97aab4d7215727df89a31f1bc21f8ad922ca213904051c145af`,
  signer fingerprint identical; kept only in scratch (`verify/emulator-proof-x86_64.apk`).

## 7. Three identical copies (one SHA-256)

| Copy | Location | Verification |
|---|---|---|
| Built/signed server artifact | `/srv/drpargal/releases/dr-pargal-academy-1.0.0.apk` | `93dc3c4c…`, 25,831,144 B |
| GitHub prerelease asset | `v1.0.0-internal.1` (prerelease, target `10d0a22`), asset `dr-pargal-academy-1.0.0.apk` | downloaded via public URL → `93dc3c4c…`, 25,831,144 B; release JSON `isPrerelease: true` |
| Brand site origin/download | brand-site repository `media/downloads/dr-pargal-academy-1.0.0.apk` served at `https://pargal.ahmedsaleh.pro/downloads/dr-pargal-academy-1.0.0.apk` | HTTP 200, `application/vnd.android.package-archive`, 25,831,144 B → `93dc3c4c…` |

**Site update:** site PR #35 merged; deployed via `tools/scripts/deploy-web.sh` (backup
`var/deploy-backups/web-dist-20261219T235426Z.tar.gz`, new asset `index-MvvUJafP.js`, nginx and
container byte-identical). Real browser check (`browser_exec`) on
`https://pargal.ahmedsaleh.pro/#/download`: file name `dr-pargal-academy-1.0.0.apk`, href the
exact download URL, displayed SHA-256 `93dc3c4c…`, 1 changelog row. Old API DB row inserted for
`pro.ahmedsaleh.drpargal` (id `021e0aad-…`, size resolved 25,831,144 B, cert fingerprint
`b042fddd…`); `/v1/releases?packageId=pro.ahmedsaleh.drpargal` and the signed site manifest agree;
legacy `pro.drbergel.academy` rows remain (`bergel-4.apk` still 200).

## 8. Installed-path proof and cleanup (no owner phone)

- Release-signed x86_64 proof APK installed on `emulator-5554` (Android 14 x86_64) after
  uninstalling the old debug-signed app; launched with no Metro (release JS bundle).
- Real UI flow over HTTPS to `staging-api.ahmedsaleh.pro`: Welcome → Create account (form opened;
  consent version shown `إصدار الشروط 2026-12-20-v1`) → filled name/email/password, checked
  consent → submit → Verify email screen → code read from the sealed `email_outbox` params with
  staging `DPA_KEY_KEK` (worker paused so nothing left the host) → verify → **Home shell**
  (`مرحبًا`, four tab bar, truthful empty subscription state).
- DB observed for the synthetic account before cleanup: user `releaseprobe.7f8f4e82@demo.invalid`
  `active`, verified, display name `Synthetic Release Probe`; `consent_records` **2** rows
  (`terms` hash `7ad1d2de…`, `privacy` hash `c4ca3b70…`, both `2026-12-20-v1`); 1 auth session;
  audit `auth.register` and `auth.email_verified`; outbox row `verify_email` pending (worker
  paused). Screenshots in scratch: `verify/01-register-open.png`,
  `verify/02-register-filled.png`, `verify/03-verify-screen.png`, `verify/04-after-verify.png`.
- **Baseline restored exactly** from post-release baseline
  `/root/.hermes/backups/drpargal-release-probe-20261219T234447Z/dpa_stg-post-release-baseline.dump`
  (163,979 B, sha256 `abd8a772…`): API/worker stopped, `pg_restore --clean --if-exists
  --single-transaction`, restarted; counts equal baseline — users 15, consent_policies 2,
  consent_records 0, app_releases 1, auth_sessions 0, auth_tokens 16, email_outbox 1, audit_log
  102 (max id 102), **probe users 0, probe outbox 0**; health 200/200; app config 200; staging 302;
  dashboard 302; pargal 200.
- Observed copy note (pre-existing, not changed in this release): `VerifyEmailScreen` renders the
  static caption `verify.expired` (“code expired…”) under the resend/change-email buttons even
  while a freshly issued code is valid; the flow accepted the code. Recorded for the next app
  polish pass.

## 9. Security evidence and gates

- **CI PR #91:** verify, security (gitleaks 8.30.1 + CycloneDX SBOM), analyze (CodeQL actions),
  CodeQL — all green; `main` merged `10d0a22`.
- **Local gitleaks 8.30.1:** `gitleaks detect --source . --redact --exit-code 1` over 244 commits,
  20,097,466 bytes — **no leaks found** (`gitleaks.log`).
- **Local Semgrep** (`p/typescript` + `p/nodejs`, ERROR severity, 24 rules / 329 files): 2
  findings, both pre-existing in unchanged files — `packages/core/src/seal.ts` and
  `services/api/src/auth/test-support.ts` (`gcm-no-tag-length`, GCM tag length not pinned). No
  finding in any file changed by this release; recorded as pre-existing follow-up, not waived
  silently.
- **Strix static review (release-intent gate):** attempted with the standard bounded command
  (`strix -t . -n -m quick --scope-mode diff --diff-base 6c74eb0 --max-budget 1.00 --max-turns 8
  --fail-on high`); **blocked — LLM credentials/endpoint unavailable** (`LLM CONNECTION FAILED:
  Missing credentials`, `strix-attempt.log`). Waiver recorded per L-06: no Strix artifact; the
  deterministic gates above (gitleaks, Semgrep, SBOM via CI, CodeQL actions) stand as security
  evidence; owner acknowledgement of the waiver is requested with this report. No dynamic scan
  ran (no target authorization beyond this internal release).
- **Gate probes:** §4 (dashboard/staging Access gates unchanged and refusing; app host API-only;
  admin path refused at Caddy and by the API gate on the dashboard origin).

## 10. Not verified (and what only the owner's phone can verify)

- **Physical install on the POCO X3 GT:** download via phone browser, the unknown-apps permission
  step, package install/launcher, first cold start on Android OEM, real TLS/network path from the
  phone carrier, and real-device `ANDROID_ID` stability with the release signing key — not
  performed; only the emulator x86_64 release-signed proof covers the app's own installed path.
- The published arm64-v8a APK was verified statically (signature, badging, ABIs, permissions,
  embedded config/bundle URL) but not launched on an arm64 device (no phone/arm64 image available).
- Dashboard/Access were probed unauthenticated (302) and via origin (403 gate / 200 SPA); the real
  owner login flow was not re-exercised.
- Two owner **offline** signing-key copies remain recorded pending owner action (STATE 2026-12-10);
  only the working encrypted keystore, R2 copy and owner-transfer copy were verified.
- Legal consent text remains synthetic placeholder; counsel review is a pre-launch gate.
- Brand-site CI's static/mobile jobs remain red on pre-existing dependency-audit advisories
  (unchanged from main; Dependabot PRs open).
- Semgrep's two pre-existing GCM tag-length findings were not fixed (outside scope).

## 11. Exact install instructions (owner phone)

1. Open `https://pargal.ahmedsaleh.pro` in the phone browser → Download for Android → tap the
   download button for `dr-pargal-academy-1.0.0.apk` (direct URL:
   `https://pargal.ahmedsaleh.pro/downloads/dr-pargal-academy-1.0.0.apk`).
2. When Android asks permission for this source: **Settings → Apps → Special app access →
   Install unknown apps →** enable it for the browser you used, return to the download, tap the
   APK and **Install**. (First install of the release key: if the debug/internal build is already
   installed with a different signature, uninstall it first.)
3. Optionally check `sha256sum` equals `93dc3c4cd9e8c98d21b5d5e17ae524ebe31a7583d2cdd886f9c60eedbb3b377a`
   (25,831,144 bytes).
4. Open **Dr. Pargal Academy**; it boots against `https://staging-api.ahmedsaleh.pro`; **Create
   account** opens with terms version `2026-12-20-v1`; register with a synthetic email
   (`@demo.invalid`); enter the emailed/outbox code; Home shell opens.

## 12. Rollback

- **Staging code:** `DPA_DEPLOY_PREVIOUS=staging-2026.12.20.1 bash infra/scripts/deploy-staging.sh
  staging-2026.12.19.6` (no migration in this release; previous Caddyfile has no
  `staging-api` route).
- **Ingress:** restore `/root/.hermes/backups/drpargal-release-deploy-20261219T233739Z/drpargal-stg.yml.before`
  (sha `e5620f01…`) with the rolling swap; delete DNS record `42397eaa2e8a566a85331bcc29084911`
  only if retiring the hostname (owner decision; Red).
- **Staging data:** restore `dpa_stg-pre-release.dump` (removes release row and consent policy) or
  `UPDATE app_releases SET status='revoked' WHERE version_code=1` and delete the two synthetic
  `2026-12-20-v1` policy rows (only if no consent_records reference them).
- **Site:** restore the brand-site repository `var/deploy-backups/web-dist-20261219T235426Z.tar.gz` into
  `apps/web` (old bundle queries the legacy package), set the new old-API release row inactive,
  remove `media/downloads/dr-pargal-academy-1.0.0.apk`; revert PR #35 / #91 if needed.
- **Published artifact:** delete GitHub prerelease `v1.0.0-internal.1` and the three file copies.

## 13. Evidence index

- Repo: `docs/adr/0038-internal-release.md`, `docs/specs/0015-internal-release.md`,
  `docs/security/signing-key.md`, this record.
- Scratch: `/root/.hermes/cache/scratch/dpa-release/` (`baseline-check.log`, `check-final.log`,
  `gate-probe.txt`, `apk-verify.txt`, `final-evidence.txt`, `consent-seed.json`,
  `consent-requirements-live.json`, `app-config-live.json`, `app-release-row.json`,
  `pre-deploy-counts.txt`, `post-release-baseline-counts.txt`, `probe-state-counts.txt`,
  `post-restore-counts.txt`, `deploy.log`, `provision-ingress.json`, `site-deploy.log`,
  `gitleaks.log`, `semgrep.log`, `strix-attempt.log`, `build-arm64.log`, `build-x86_64.log`,
  `graph-before/queries.txt`, `verify/*.png`, `verify/gh-asset.apk`,
  `verify/emulator-proof-x86_64.apk`).
- Host backups: `/root/.hermes/backups/drpargal-release-deploy-20261219T233739Z/`,
  `/root/.hermes/backups/drpargal-release-probe-20261219T234447Z/`.
- Host receipts: `/srv/drpargal/staging/receipts/20261219T233921Z-staging-2026.12.20.1.json`;
  site deploy backup in the brand-site repository `var/deploy-backups/web-dist-20261219T235426Z.tar.gz`.
