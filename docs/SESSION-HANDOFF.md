# Session Handover — Phase 0 close, Phase 1 approved

**Date:** 2026-12-10, session close (Africa/Cairo).
**Next session starts with:** the cold-start situation report, then Phase 1 foundation.
**Phase 0 evidence commit:** `7ec6f41` (previous `main`).
**Close-out PR:** https://github.com/AhmedFayala/dr-pargal-academy/pull/1.

## 1. What was decided this session

The owner approved **Phase 1 foundation** with these conditions:

| # | Ruling |
|---|---|
| 1 | Phase 1 scope: monorepo, auth, entitlement ledger, staging, backups, monitoring, API contract. |
| 2 | No production launch, no public student ingress, no payment charging. |
| 3 | K1 Egyptian-network leg gates **Phase 2 acceptance**. |
| 4 | K3 physical-device leg gates **Phase 3 acceptance**. |
| 5 | Two offline signing-key copies are the owner's action before code depends on the key. |
| 6 | No direct commits to `main`. Every change through a PR with green checks. Owner approves PRs touching infra, migrations, workflows, ADRs, and security; the agent may admin-merge docs/CI-only PRs with the reason recorded. |
| 7 | Remove birth date from registration data unless counsel justifies it; do not collect personal data that serves no decision. |
| 8 | 4K capacity gate accepted for launch. |
| 9 | Projects board is optional; `docs/PROJECT-BOARD.md` fallback is enough. |
| 10 | Sessions end at **350k–450k context**. This close session reached ~516k; that is the last exception. |

## 2. What was delivered in Phase 0

### Repository and governance

- Public repo: https://github.com/AhmedFayala/dr-pargal-academy
- Ruleset `main-protection` id 29192522: active; deletion and non-fast-forward blocked; 1 review; required checks `verify`, `security`, `analyze`; strict up-to-date; admin bypass.
- Secret scanning + push protection enabled.
- CodeQL `actions` workflow green; 0 code-scanning alerts; 0 secret-scanning alerts.
- Dependabot alerts + security updates enabled; Actions ecosystem only in Phase 0.
- 36 labels; 6 milestones (M0–M5).
- Projects v2 board not created: token lacks `project` scope. Optional by owner ruling.
- 10 ADRs (0001–0010), AGENTS.md, STATE.md, specs 0001–0002, cold-start runbook, verification template, legal drafts, counsel questions.

### K1 storage — partial pass

- R2 buckets: `dpa-sources`, `dpa-media`, `dpa-artifacts`, `dpa-backup`.
- Presigned PUT 100 MB: HTTP 200, 6.084 s, ~16.4 MB/s.
- Presigned GET 100 MB: HTTP 200, 1.672 s, ~62.7 MB/s; TTFB 0.292 s.
- Expired URL: HTTP 403. CORS preflight: HTTP 204.
- Multipart resume: 3 × 5 MiB parts, pause, complete; 15,728,640 bytes exactly.
- **Egyptian-network leg: BLOCKED.** Phone bridge down (`127.0.0.1:2222` absent), no adb device. Gates Phase 2 acceptance.

### K2 transcode — pass for launch ladder

| Rung | Wall | Peak RSS | Output | Segments |
|---|---|---|---|---|
| 360p / 600 kbps | 2:20.37 | 213 MB | 170 MB | 300 |
| 480p / 1,200 kbps | 2:59.85 | 238 MB | 301 MB | 300 |
| 720p / 2,500 kbps | 4:43.03 | 312 MB | 586 MB | 300 |
| 1080p / 4,500 kbps | 7:20.26 | 466 MB | 1.1 GB | 300 |
| **Total** | **17:22** | **466 MB** | **2.16 GB** | **1,200** |

- VMAF: **93.96** at 1080p (≥93), **96.78** at 720p (≥85).
- 720p slide text was inspected and is legible.
- 4K: 2160p 19:31 / 1,452 MB; 1440p 10:29 / 906 MB. **Capacity-gated**: 2160p is ~1.0× realtime; a 5-hour 4K master is an overnight/dedicated-worker job.

### K3 player — emulator pass, physical blocked

- 30 min, 720p, 300 × 6 s AES-128 HLS from R2.
- Expo 58.1.2 / RN 0.88.2 / `expo-video` 58.0.14, Android 14 API 34 emulator.
- ExoPlayer/Media3 1.9.1; `PLAYING(3)`; position 13.418 s → 25.565 s in 8 s.
- Pause at 35.127 s; resume at 38.178 s; fast-forward 43.621 s → 64.099 s.
- Final position **625.411 s (10:25)**; no playback error. Full 30 min not completed.
- Watermark `student@example.com · K3 proof` present; `FLAG_SECURE` screenshot is a 0-byte file.
- **Physical device / 4G / token expiry / lease: UNKNOWN.** Physical leg gates Phase 3 acceptance.

### K4 signing key — generated, custody partial

- Application ID `pro.ahmedsaleh.drpargal`; RSA 4096; valid to 2054-04-27.
- **SHA-256:** `B0:42:FD:DD:D2:02:E7:1F:BB:8D:DA:96:AD:D3:F9:95:B6:06:84:CF:20:F9:B1:4F:CF:6B:A1:BB:AF:DB:89:01`
- **SHA-1:** `5B:82:22:CF:1D:D4:B6:2E:4D:03:F1:59:9E:AD:0A:8C:BF:B6:74:3F`
- Encrypted keystore: `/etc/dr-pargal/keys/drpargal-release.p12.enc` (0600); SHA-256 `c46fa86600786869d6641261cac0d27f050cc2c2ab01d2217b4a41d9e1fcbb46`.
- Off-host copy: R2 `dpa-backup/signing/drpargal-release.p12.enc`.
- Owner-transfer copy: `/root/.hermes/custody/dr-pargal-signing/drpargal-release.p12.enc` (0600).
- Passphrase: `/etc/dr-pargal/secrets/signing.env` (0600).
- **Two offline copies: pending owner action.** No release signed; ADV registration deferred; no fee spent.

### Baseline and disk

- Initial: 77 GiB free (49% used), load 0.29, RAM 2,957 MiB used, 31 services, 7 containers, 18 images, 28 listeners.
- Post-test idle: 74 GiB free (52%), load 1.21, RAM 1,976 MiB used, 13,454 MiB available.
- Frozen `bergel-*` stack ~133 MB total memory.
- Disk guard `/usr/local/sbin/drpargal-disk-guard` + `drpargal-disk-guard.service` + 15-minute timer; warn 70% used, critical 80%; forced-critical test wrote `ALERT_DISK`, normal run cleared it.

## 3. Blocked items and owners

| Item | Owner | Gates |
|---|---|---|
| K1 Egyptian-network leg | Ahmed: run one presigned PUT/GET from an Egyptian phone/bridge | Phase 2 acceptance |
| K3 physical-device leg | Ahmed: start the phone bridge or attach a low-end and mid-range Android device | Phase 3 acceptance |
| Two offline signing-key copies | Ahmed: copy encrypted keystore + passphrase record to two offline media | Before code depends on the key |
| Projects v2 board | Optional; `gh auth refresh -s project` if wanted | Nothing |

## 4. Exact next action

A new session must:

1. Read `AGENTS.md`, `docs/STATE.md`, this handover, and `docs/adr/README.md`.
2. Run `bash scripts/verify-state.sh`.
3. Recall the `project:dr-pargal-academy` bank facts.
4. Produce the 10-line situation report.
5. Then create `feat/phase1-foundation` from `main` and open a PR for the monorepo skeleton. No direct commit to `main`.

Phase 1 starts only after that cold-start report. No production launch, no public student ingress, no payment charging.

## 5. Things that must not be re-litigated

- Registration is open to any age; guardian seam disabled; legal review pre-launch.
- No birth date unless counsel justifies it.
- Public repository; no secrets, no student data, no course content, no license file.
- One signing key; never regenerated; no CI signing.
- Android registration deferred; a later package/key change and reinstall is accepted.
- 4K is capacity-gated, not a launch requirement.
- Projects board is optional.
- Sessions end at 350k–450k context.
- PR-only workflow; owner approves protected paths; agent admin-merges docs/CI-only with reason.

## 6. Memory bank index

The durable facts are retained in the `hermes-myai` bank under `project:dr-pargal-academy`, one fact per retain, pointer-grade. The intended set is:

1. Phase 1 approval and its 10 conditions → `docs/STATE.md`, this handover.
2. Repository identity and PR-only workflow → repo URL, `AGENTS.md`, ruleset id.
3. K1 local pass + Egyptian leg blocked → `docs/verification/K1.md`, gate report.
4. K2 1080p pass + 4K capacity gate → `docs/verification/K2.md`.
5. K3 emulator pass + physical gate → `docs/verification/K3.md`.
6. Signing key fingerprint and custody paths → `docs/security/signing-key.md`, K4.
7. R2 buckets / domain / package ID → ADR-0002/0004, `AGENTS.md`.
8. Birth-date removal and data-minimization ruling → this handover, `AGENTS.md`.
9. Session context rule 350k–450k → `AGENTS.md` §Session lifecycle.
10. Baseline and disk guard → `docs/verification/PHASE0-BASELINE.md`.
11. Blocked items and owners → this handover, `docs/STATE.md`.
12. Phase 1 scope and closed surfaces → this handover, `docs/STATE.md`.

The actual document IDs are listed in the closing report and can be retrieved with `list_memories(tags=["project:dr-pargal-academy"], tags_match="all_strict")`.

## 7. Cold-start checklist

- [ ] Read AGENTS, STATE, this handover, ADR index.
- [ ] `bash scripts/verify-state.sh` passes.
- [ ] Bank recall returns the 12 project facts.
- [ ] Situation report covers phase, deployed SHA, health, migration count, decisions, backup, issues, next action, signing fingerprint, storage bucket.
- [ ] No fact is accepted from conversation alone.

## 8. Known issues

- Physical Android device unavailable; phone bridge down.
- Egyptian-network K1 leg not run.
- Two offline signing-key copies pending.
- Projects v2 board not created (optional).
- Android registration deferred; 2027 verification wave remains a post-launch risk.
- This close session exceeded the new 350k–450k context rule; the rule starts with the next session.
