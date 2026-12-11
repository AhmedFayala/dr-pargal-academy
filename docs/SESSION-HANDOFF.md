# Session Handover — Increment 7 merged, Increment 8 next

**Date:** 2026-12-11, Increment 7 merge close (Africa/Cairo).
**State of the board:** `main` carries Increment 7 as `4d1fe3a3df3b8231214053f1760d6f717747e723` (PR #20, squash, owner-approved 2026-12-11T04:57:55Z). Main checks are green on that SHA. Staging remains deployed from tag `staging-2026.12.10.4`.
**Next session starts with:** the cold start, then **Increment 8** — backups and restore drill.

| Item | State |
|---|---|
| Merge | `4d1fe3a3` (PR #20, squash, owner-approved; PR head `d7a9eb3` green on verify/security/analyze/CodeQL) |
| Branch | `feat/phase1-increment7-staging-ingress`, merged; safe to delete |
| `main` | `4d1fe3a3`; `verify`, `security`, `analyze`, CodeQL green |
| Deployed tag | `staging-2026.12.10.4` = `422b5d027e00f112061dbfa5a8db9d48336867c8` |
| Staging | `https://staging.ahmedsaleh.pro` — Cloudflare Access, owner OTP policy only |
| Tunnel | `drpargal-stg-ingress` (`23306e9b-3000-4674-9a47-356624f9d1a7`), 4 QUIC connections |
| Units | `drpargal-stg.service`, `drpargal-stg-tunnel.service`, enabled |
| Full gate | `pnpm check` exit 0; 186 tests / 24 files |
| Evidence | `docs/verification/INCREMENT-7.md` |

## 1. What Increment 7 delivers

- Compose project `drpargal-stg`: Caddy, API, worker, PostgreSQL; `migrate` under the `tools`
  profile. One published port `127.0.0.1:18080`; API/worker/Postgres unpublished.
- Edge network `172.28.0.0/24` (Caddy + API, non-internal so the publish binds); data network
  `172.29.0.0/24` internal.
- Resource caps per ADR-0003; base images digest-pinned; application images tagged by deploy tag.
- Deploy from an annotated tag with receipts; rollback to the previous tag with a receipt.
- Dedicated Cloudflare Tunnel and Access application; Access created before DNS.
- API `/health/ready` (bounded DB probe) separate from `/health/live`; security headers; exact
  CORS allowlist; trusted proxy CIDR for `CF-Connecting-IP`.
- Worker runtime loop with bounded interval and graceful shutdown.
- `scripts/staging-guard.sh` enforces the compose/unit/Caddy invariants in CI.

## 2. Measured evidence (summary)

| Evidence | Value |
|---|---|
| Loopback listener | `127.0.0.1:18080` via docker-proxy |
| Unauthenticated request | `302` to `cloudflareaccess.com` |
| Authenticated HTTPS smoke | 22 / 22 through the tunnel |
| Readiness with Postgres stopped | live 200, ready 503 |
| Readiness after recovery | live 200, ready 200 |
| Unit stop/start | 18 s to all healthy; listener and health restored |
| Rollback | `.4` → `.3`, receipt `previous_tag: staging-2026.12.10.4`, health 200/200 |
| Staging memory | ~87 MiB across four containers |
| Disk delta | +8 GB images/build cache; 63 GB free |
| Other projects | all `bergel-*` containers and `drpargal-dev-postgres-1` untouched |
| Static scans | gitleaks clean; semgrep 1 pre-existing accepted; trivy 0 HIGH/CRITICAL |

Full receipts: `docs/verification/INCREMENT-7.md`.

## 3. Open items

| Item | State |
|---|---|
| Owner PR approval | Granted; PR #20 merged as `4d1fe3a3` |
| Owner interactive Access login | Not exercised; policy and deny-by-default verified |
| Brevo + SPF/DKIM/DMARC | Out of scope this session; open |
| Strix static review | Still owed at Increment 10 |
| K1 Egyptian leg / K3 physical leg | Still blocked |
| Two offline signing-key copies | Owner action before APK signing |
| Docker image/cache growth | 13.67 GB reclaimable images, 6.32 GB build cache; no prune run |

## 4. Exact next action

1. Cold-start: `AGENTS.md`, `STATE.md`, this handover, ADR index, `verify-state.sh`, bank recall.
2. Increment 8 begins in a fresh session: backups and the restore drill, per ADR-0009 and the
   sequencing ruling. Nothing from Increment 7 is awaiting approval.
3. Keep staging healthy; no production launch, no public student ingress, no payment charging.

## 5. Gates for later increments

- **Staging deploy:** annotated tag only; `deploy-staging.sh` refuses a lightweight tag and
  records tag, commit, image IDs, and health.
- **Rollback:** `rollback-staging.sh <previous-tag>`; migrations are forward-only and this
  increment changes no schema.
- **Ingress:** one tunnel per exposure; never add a hostname to another project's tunnel.
- **Access:** create the application before DNS; preserve `options_preflight_bypass` on every
  app update (the smoke-token revoke resets it if omitted).
- **CORS:** exact origins only; no wildcard; preflights bypass Access but every non-preflight
  request requires it.
- **Health:** liveness never depends on Postgres; readiness is a 2 s DB probe.
- **Secrets:** `/etc/dr-pargal/secrets/staging.env` 0600; PEM keys are inline escaped values for
  the non-root container. No secret in git, logs, receipts, or the PR.
- **Compose:** edge network must stay non-internal for the published port; data network stays
  internal.
- **Images:** base images pinned by digest; application image IDs are per-build, recorded in the
  receipt.
- **Session context:** end sessions at 350k–450k.

## 6. Things that must not be re-litigated

- Access is required on staging; owner OTP policy only.
- No public port; UFW remains `22/tcp` only.
- One dedicated tunnel; no sharing with `bergel-*` or `engram-*`.
- Resource caps from ADR-0003.
- Backend first, completely; the admin dashboard follows D1.
- No production launch, no public student ingress, no payment charging in Phase 1.
- Public repository; no secrets, student data, course content, or license file.
- Contracts stay generated; `/health/ready` is part of the contract.
- Owner approval for `infra/`, `.github/workflows/`, ADRs, and security docs.

## 7. Memory bank index

Retained in the `hermes-myai` bank under `project:dr-pargal-academy` before stopping (one fact
per call, confirmed with `get_operation`):

| Card | operation_id |
|---|---|
| Increment 7 branch, deployed tag, PR #20 open | `a4e7778a-1075-4077-9b54-f816230f85ea` |
| Staging topology, listener, tunnel id, Access state | `9ac0afa4-6a23-4f49-aa61-80b187a7014d` |
| Deploy/rollback receipts and health/restart evidence | `28374c3d-a6de-40bb-8f0b-d51ce6b7aa24` |
| Static-scan caps, results, and test counts | `c20a8966-cfaf-416e-886d-f70c8190d153` |
| Open items (owner login, Brevo, image reproducibility) | `952de4c7-58c6-4bfa-9d7a-531bfae5196d` |
| Increment 7 merged as `4d1fe3a3` via PR #20; main green; Increment 8 next | `ec9dbb8b-0e2c-48bd-a911-67b244e5fc93` |

## 8. Cold-start checklist

- [ ] Read AGENTS, STATE, this handover, ADR index.
- [ ] `bash scripts/verify-state.sh` passes.
- [ ] Bank recall returns the current project facts.
- [ ] Confirm the PR state and that `main` is still `3284945`.
- [ ] Situation report covers phase, deployed SHA, health, migration count, decisions, backup,
      issues, next action, signing fingerprint, storage bucket.
- [ ] No fact is accepted from conversation alone.

## 9. Known issues

- Owner interactive Access login is unverified; only the policy, 302, and token smoke are proven.
- Access preflight bypass is edge configuration; the API still enforces exact origins.
- Staging image IDs differ across rebuilds of the same tag.
- Brevo transport and SPF/DKIM/DMARC are open; worker uses the log transport.
- Host reboot was not performed; unit stop/start is the restart proof.
- `docker system df` holds reclaimable images and build cache; no prune was authorized.
- `scripts/verify-state.sh` still prints `deployed: none (Phase 0)` and must learn the staging/deploy state in Increment 8 housekeeping; the guard checks themselves pass.
- Existing Increment 1–5 issues remain: `x-device-id` gap, admin step-up at Increment 6,
  reconciliation manual, Strix blocked, K1/K3 legs blocked.
