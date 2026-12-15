# Increment 6 — staging deploy behind the Access gate (task 2)

**Date:** 2026-12-15 (Africa/Cairo).
**Tag:** `staging-2026.12.15.1` (annotated), resolving to `d9607a98ffad438743990c525f64af814393dad7`.
**Previous tag:** `staging-2026.12.11.3` (`df3d03b8485209018b1f9d12cfcf8c452104a4b6`).
**Final receipt:** `/srv/drpargal/staging/receipts/20261215T145218Z-staging-2026.12.15.1.json`.
**Scope:** staging deploy, single-owner Access gate, and synthetic seed only. No owner account,
TOTP enrolment, Mohamed gate access, production change, or charge. Task 3 not started.

## 1. Code and tag

| Item | Value |
|---|---|
| Infra PR | #46 `c3a0f09` — dashboard host routing, Access app + DNS, admin static build, seed/smoke tooling, guards |
| Follow-up PR | #47 `d9607a9` — scratch admin image gets an explicit `docker create` command |
| Merge base | main was `73efe2c1931e73a079340b6007e3ff74c04db3dd`; final is its descendant `d9607a98…` |
| Checks | `verify`, `security`, `analyze`, CodeQL green on both PR heads before merge |
| Tag retarget | The first tag attempt pointed at `c3a0f09`; the first deploy failed before any service switch with `Error response from daemon: no command specified` (scratch image had no CMD). PR #47 fixed the create command; the tag was deleted and re-pushed at `d9607a9` before any deploy ran. No receipt was written for the failed attempt. |
| Admin bundle | `/srv/admin/index.html` sha256 `4f34f8685a169d8e044ba71bae88dd8154d69c1a676285bcc22f238d212c301e`; JS `87383cd2…`; CSS `012b92ef…` |
| Receipt images | api `sha256:50720c05…`, worker `sha256:002582ce…`, admin `sha256:ef4e4b08…` |
| Migration | `0006` applied on `dpa_stg`; `admin_sessions`, `admin_totp`, `admin_step_ups`, `lessons`, `plans` present; zero owner rows remain (`select role,status,count(*) from users group by 1,2` → only `student|pending|1` plus synthetic students) |

## 2. Ingress and gate

| Item | Value |
|---|---|
| Tunnel | Existing `drpargal-stg-ingress` id `23306e9b-3000-4674-9a47-356624f9d1a7`, local config, 4 QUIC connections, unchanged credentials file |
| Tunnel config | `/etc/cloudflared/drpargal-stg.yml` sha256 `e5620f012d5833b5d333dfd393156ae26e445bd0be3c8eafff5e296038e9b28e`; rules `staging.ahmedsaleh.pro → http://127.0.0.1:18080` and `dashboard.ahmedsaleh.pro → http://127.0.0.1:18080`, then 404 |
| Connector move | Zero-gap swap: second connector registered 4 connections, staging answered 302 during the swap, permanent unit restarted and registered 4, swap unit stopped; one cloudflared process remains |
| Access app (dashboard) | `91500ada-e1dd-46f7-b5ca-01dbad8aed72`, domain `dashboard.ahmedsaleh.pro`, self-hosted, OTP IdP, session 24h, `options_preflight_bypass: false`, **one** policy `Owner OTP Allow` / `allow` with **one** email whose sha256 prefix `31d6722c2d8f` matches the privately held alert address |
| Access app (staging) | `ec6539a1-7e23-4152-bb65-ca700df2f6d5` unchanged; one policy, `options_preflight_bypass: true` |
| DNS | `dashboard.ahmedsaleh.pro` CNAME → `23306e9b-3000-4674-9a47-356624f9d1a7.cfargotunnel.com`, proxied, ttl 1, id `da416210f285be005c2d822fcfca6995`; created after the Access app. Staging record `327464a5…` unchanged. |
| Service tokens | Final account list is empty (`0`); temporary smoke tokens were deleted and the dashboard app policy returned to 1 |
| Surface | No new public port, no UFW change (22/tcp only), no wildcard listener; Caddy still publishes only `127.0.0.1:18080` |
| Origin route | Caddy `@dashboard host dashboard.ahmedsaleh.pro` serves `/srv/admin` SPA with `try_files {path} /index.html`, proxies `/v1/*` and `/health/*` to `api:3000`; default handler keeps the staging API-only behaviour |

## 3. Deploy and rollback proof

1. Backups before any switch: `/root/.hermes/backups/drpargal-inc6-deploy-20261215T144513Z/`
   holds `Caddyfile.previous`, `compose.stg.yml.previous`, `drpargal-stg.yml.previous`,
   `staging.env.previous` (0600), previous tag/commit, `srv-admin.previous.txt` (`absent`), and
   `SHA256SUMS`.
2. Final deploy receipt `20261215T145218Z` records `tag=staging-2026.12.15.1`, commit
   `d9607a98…`, `previous_tag=staging-2026.12.11.3`, images, static index hash, health `200/200`.
3. Rollback proof: `infra/scripts/rollback-staging.sh staging-2026.12.11.3` wrote receipt
   `20261215T145148Z` with `action=rollback`, `previous_tag=staging-2026.12.15.1`, health
   `live=200 ready=200`; containers ran `stg-staging-2026.12.11.3`; under the old edge
   `dashboard.ahmedsaleh.pro` on loopback answered `404` (old Caddyfile has no dashboard route).
   The tag was then redeployed (`20261215T145218Z`). Application rollback is proven; a full
   surface removal is recorded below and was not executed in reverse.
4. Full rollback/removal path if the site must disappear: redeploy `staging-2026.12.11.3` with
   `DPA_DEPLOY_PREVIOUS`, restore the recorded tunnel config and Access/DNS deletions, restart the
   connector, and confirm staging 302 / smoke and landing 200.

## 4. Synthetic seed

Command: `python3 infra/scripts/seed-staging-demo.py seed|remove|counts` (runs through
`docker exec drpargal-stg-postgres-1 psql -U dpa_migrator -d dpa_stg`).

Marking in the data itself: users `synthetic.student.NN@demo.invalid` (RFC 2606) with
`[SYNTHETIC TEST]` display names and an unusable password sentinel; courses/lessons/plans
`test-seed-*` slugs and `[SYNTHETIC TEST]` / `[اختبار اصطناعي]` titles; orders and entitlement
events keyed `test-seed-*` with `synthetic test seed` reasons; `app_config.synthetic_demo_seed`
marker row.

| Section data | Count |
|---|---:|
| Students (active / pending / disabled) | 12 (8 / 2 / 2) |
| Courses (published / draft / archived) | 3 (1 / 1 / 1) |
| Lessons (published / draft) | 9 (5 / 4) |
| Plans (active / archived) | 4 (3 / 1) |
| Orders (paid / pending / refunded / failed / cancelled) | 21 (15 / 2 / 2 / 1 / 1) |
| Entitlement events | 21 |
| Active entitlements (derived) | 11 |
| Owner rows | 0 |
| Seed marker | 1 |
| Pre-existing staging rows | 1 `student|pending` at `example.invalid`, 1 audit row (untouched) |

Idempotence and removal proof (actual sequence, counts identical each line):
`counts` → 0 synthetic; `seed` → 12 students / 3 courses / 9 lessons / 4 plans / 21 orders /
21 events / marker 1; `seed` again → identical; `remove` → 0 synthetic / marker 0 (owners still 0);
`seed` → identical counts restored; `counts` → identical. Removal deletes only marked rows and
disables the `entitlement_events_append_only` trigger for the delete statement inside the
transaction, re-enabling it before COMMIT. No owner account, TOTP secret, session, or audit row is
created.

## 5. Verification evidence

| Check | Result |
|---|---|
| Unauthenticated path matrix (18 variants incl. `/`, `//`, `/%2f`, `/v1/admin%2Foverview`, `/%2Fv1/admin/overview`, `/v1//admin/overview`, case variants, `%2e%2e`, `%76%31`, `/health/live`, `/.env`) | All blocked at the edge: 17 × `302` to `https://myteam-access.cloudflareaccess.com/...`; `/.env` → Cloudflare `403` WAF page; none returned app HTML/API |
| Gate admits one email | Access API: dashboard app has 1 policy, 1 allow include, 0 other includes; email fingerprint `31d6722c2d8f` equals the alert address fingerprint; 0 service tokens after cleanup |
| Health/readiness | Loopback `127.0.0.1:18080` with Host dashboard: `/health/live` 200, `/` 200, `/v1/admin/overview` 403 `GATE_REQUIRED`; through edge using temporary service token: `/health/live` 200, `/health/ready` 200, `/` 200 SPA shell, JS asset 200 immutable, admin requests 403 `GATE_REQUIRED` |
| Seven sections with synthetic data | Deployed `AdminSectionsService` against `dpa_stg` as migrator returned contract-valid payloads for all seven sections (overview kpis 8/11/579300/399800 with 12 chart weeks; students 13 incl. 12 synthetic; payments 21; courses 3; plans 4; reports 30 buckets; settings owners 0); browser render of the deployed `/srv/admin` bundle: 28/28 cells pass (7 sections × light/dark × ar/en, one h1, theme/lang/dir correct, seeded markers present, 0 console errors) |
| Landing and existing staging | `pargal.ahmedsaleh.pro` 200; `staging.ahmedsaleh.pro` unauth 302; staging smoke 22/22 passed (temporary token deleted, policy back to 1); UFW 22/tcp only; no new listener |
| Monitors | `drpargal-monitor` dry run: 9/9 signals `ok`; tunnel 4 connections; timers active |
| Rollback | Proven as §3 above (rollback receipt `live=200 ready=200`, then final redeploy) |

### Not verified in this task

- Authenticated owner browser flow through the gate: staging has zero owner rows and no TOTP
  enrolment by scope, so no owner login could be completed. The gate block, policy shape, origin
  JWT gate fail-closed, and temporary service-token reachability are verified; owner sign-in is
  task 3's first live check.
- Live mutations/step-up against the staging API and the 15-minute idle / 8-hour absolute probes:
  require an owner session; still open from `INCREMENT-6.md`.
- The seven-section browser render used the deployed `/srv/admin` bytes and payloads produced by
  the deployed section service from `dpa_stg`, with only the auth/session boundary stubbed; it is
  not a full browser session through Cloudflare Access.
- Low-end physical device, Lighthouse, and screen-reader items remain as recorded in
  `docs/verification/INCREMENT-6.md`.
