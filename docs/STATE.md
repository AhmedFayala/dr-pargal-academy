# Project State

**Phase:** **1 approved — not started.** Phase 0 closed on 2026-12-10.

**Last updated:** 2026-12-10 (session close, Africa/Cairo).

**Deployed application:** none. No production service exists.

**Repository:** https://github.com/AhmedFayala/dr-pargal-academy (public).

**Current handover:** `docs/SESSION-HANDOFF.md`.

## Phase 1 approval (owner, 2026-12-10)

Phase 1 foundation is approved with these conditions:

| # | Condition |
|---|---|
| 1 | Scope: monorepo, auth, entitlement ledger, staging, backups, monitoring, API contract. |
| 2 | No production launch, no public student ingress, no payment charging. |
| 3 | K1 Egyptian-network leg gates **Phase 2 acceptance**. |
| 4 | K3 physical-device leg gates **Phase 3 acceptance**. |
| 5 | Two offline signing-key copies are the owner's action **before code depends on the key**. |
| 6 | **No direct commits to `main`.** Every change goes through a PR with green checks. Owner approves PRs touching infra, migrations, workflows, ADRs, and security; the agent may admin-merge docs/CI-only PRs with the reason recorded. |
| 7 | **Remove birth date from registration data** unless counsel justifies it. Do not collect personal data that serves no decision. |
| 8 | 4K capacity gate accepted for launch. |
| 9 | Projects board is optional; the documented fallback (`docs/PROJECT-BOARD.md`) is enough. |
| 10 | Sessions end at **350k–450k context**. The close procedure is project law. |

## Current facts

| Fact | Value | Verified |
|---|---|---|
| Host | `MyAi`, Ubuntu 26.04.1 LTS, kernel 7.0.0-43, 8 vCPU, 15,430 MiB RAM | 2026-12-10 |
| Docker | 29.9.1, Compose 5.6.0, cgroup v2 | 2026-12-10 |
| R2 buckets | `dpa-sources`, `dpa-media`, `dpa-artifacts`, `dpa-backup` | 2026-12-10 |
| Domain | `ahmedsaleh.pro` on Cloudflare; `app`, `academy`, `media`, `get` reserved | 2026-12-10 |
| Android package | `pro.ahmedsaleh.drpargal` (no production APK yet) | 2026-12-10 |
| Signing key | RSA 4096; SHA-256 `B0:42:FD:DD:D2:02:E7:1F:BB:8D:DA:96:AD:D3:F9:95:B6:06:84:CF:20:F9:B1:4F:CF:6B:A1:BB:AF:DB:89:01` | 2026-12-10 |
| Signing custody | Encrypted keystore `/etc/dr-pargal/keys/drpargal-release.p12.enc`; off-host R2 copy; owner-transfer copy; **two offline copies pending owner** | 2026-12-10 |
| Repository settings | Public; ruleset `main-protection` id 29192522; required checks `verify`, `security`, `analyze`; 1 review; no force push/deletion | 2026-12-10 |
| Secret scanning | Enabled + push protection enabled | 2026-12-10 |
| Code scanning | CodeQL `actions` workflow green; 0 alerts | 2026-12-10 |
| Dependabot | Alerts + security updates enabled; Actions ecosystem only in Phase 0 | 2026-12-10 |
| Review workflow | PR-only; docs/CI-only may be admin-merged with reason recorded; protected paths need owner approval | 2026-12-10 |
| Project board | Optional; source-controlled fallback `docs/PROJECT-BOARD.md` | 2026-12-10 |
| Google Play / ADV | Not registered; deferred by owner ruling | 2026-12-10 |
| Production ingress | None. No public hostname for this project is live. | 2026-12-10 |
| Session limit | End sessions at 350k–450k context; this session closed at ~516k | 2026-12-10 |

## Phase 0 — closed

- [x] Public repository created; ruleset, secret scanning, push protection, CodeQL, Dependabot, labels, milestones.
- [x] `AGENTS.md`, ADRs 0001–0010, specs 0001–0002, cold-start runbook, verification template, legal drafts.
- [x] K1 storage: local PUT/GET/CORS/expiry/multipart pass; **Egyptian-network leg blocked**.
- [x] K2 transcode: 1080p full ladder 17:22, 466 MB peak, VMAF 93.96/96.78, text legible; **4K capacity-gated** (2160p 19:31, 1440p 10:29).
- [x] K3 player: emulator PASS (AES-128, position 625.411 s, pause/resume/seek, watermark, FLAG_SECURE); **physical/4G blocked**.
- [x] K4 signing key: RSA 4096, encrypted, fingerprint recorded; registration deferred.
- [x] Baseline load/disk + disk guard installed and tested.
- [x] Phase 0 gate report `docs/verification/PHASE0-GATE.md`; owner approved Phase 1 with conditions.

## Phase 1 — next actions

1. New session performs the cold start: `AGENTS.md` → `docs/STATE.md` → `docs/SESSION-HANDOFF.md` → ADR index → `scripts/verify-state.sh` → bank recall → 10-line situation report.
2. Create `feat/phase1-foundation` from `main`; open a PR.
3. Build the monorepo skeleton: `apps/{mobile,admin,site}`, `services/{api,worker}`, `packages/{contracts,db,core,config}`.
4. Implement auth (no birth date), entitlement ledger, staging compose, backups, monitoring, and the versioned API contract.
5. Keep production, public student ingress, and payment charging closed.
6. Close K1 Egyptian leg before Phase 2 acceptance; close K3 physical-device leg before Phase 3 acceptance.
7. Owner: copy signing key + passphrase record to two offline media before code depends on the key.

## Blocked / owner actions

| Item | Owner action | Gates |
|---|---|---|
| K1 Egyptian-network leg | Run one presigned PUT/GET from an Egyptian connection | Phase 2 acceptance |
| K3 physical-device leg | Start the phone bridge or attach a low-end and mid-range Android device | Phase 3 acceptance |
| Two offline signing-key copies | Copy encrypted keystore + passphrase record to two offline media | Before code depends on the key |
| Projects v2 board | Optional; `gh auth refresh -s project` if wanted | Nothing |

## Known issues

- No physical Android device is attached to this host (`adb devices` empty) and the phone reverse bridge is down (`127.0.0.1:2222` absent).
- The Egyptian-network leg of K1 cannot be run from Amsterdam; it needs an Egyptian vantage.
- Android developer registration is deferred by owner ruling; the 2027 verification wave remains a known post-launch risk.
- Two offline signing-key copies require owner action; the encrypted transfer copy is prepared.
- The Phase 0 close session reached ~516k context; the 350k–450k rule starts with the next session.
