# Phase 0 Gate Report — Dr. Pargal Academy

**Date:** 2026-12-10, 15:48 EET (12:48 UTC).
**Model / provider:** `deepseek-ai/DeepSeek-V4.1-Flash-1017` / custom (runtime-reported).
**Hermes:** v0.23.1+2.g08191ce.
**Host:** `MyAi`.
**Scope:** Phase 0 only — repository, documents, storage proof, transcode benchmark, player proof, signing key, baseline, disk alerts. No production launch, no public ingress for students, no payment charging, no other project touched.

**Claim grades:** **VERIFIED-OBS** = command/live output in this session; **VERIFIED-SRC** = official source cited; **ASSUMED** = stated assumption; **UNKNOWN** = not settled.

---

## 0. Verdict

| Area | Result |
|---|---|
| Repository and governance | **PASS** — public repo, active ruleset, required checks, review, secret scanning, push protection, CodeQL, Dependabot, labels, milestones. Project board **blocked** on token scope. |
| Documents and ADRs | **PASS** — AGENTS.md, STATE, ADRs 0001–0010, specs, runbooks, legal drafts, verification template. |
| K1 storage | **PARTIAL PASS** — PUT/GET/CORS/expiry/multipart pass from the server; **Egyptian-network leg BLOCKED**. |
| K2 transcode | **PASS for the launch ladder** — 30 min 1080p full ladder 17:22, 466 MB peak, VMAF 93.96/96.78, text legible. 4K is **capacity-gated** (2160p 19:31 for a 20 min source). |
| K3 player | **PASS on emulator; physical/4G legs BLOCKED** — AES-128 HLS playing, position advancing, pause/resume/seek, watermark, FLAG_SECURE. |
| K4 signing key | **PASS for key generation** — RSA 4096, encrypted, fingerprint recorded, off-host copy. Two offline copies **pending owner action**. Registration deferred by ruling. |
| Baseline and disk alerts | **PASS** — baseline captured; disk guard installed, timer active, forced critical test passed. |

**The Phase 0 gate is not fully green.** Four items need owner action: the Egyptian-network K1 leg, physical-device K3, the Projects v2 board scope, and the two offline signing-key copies. None of them blocks starting Phase 1 foundation work; K1/K3 should close before Phase 2/3 acceptance.

---

## 1. Repository and verified settings

**URL:** https://github.com/AhmedFayala/dr-pargal-academy

| Setting | Live value | Grade |
|---|---|---|
| Visibility | `public` | VERIFIED-OBS |
| Default branch | `main` | VERIFIED-OBS |
| Discussions / Projects | enabled / enabled | VERIFIED-OBS |
| Wiki | disabled | VERIFIED-OBS |
| Secret scanning | **enabled** | VERIFIED-OBS |
| Push protection | **enabled** | VERIFIED-OBS |
| Dependabot security updates | **enabled** | VERIFIED-OBS |
| Code scanning | CodeQL `actions` workflow green; alerts `[]` | VERIFIED-OBS |
| Actions | enabled; allowed actions `selected`; `sha_pinning_required: true` | VERIFIED-OBS |
| Default workflow token | `read`; cannot approve PR reviews | VERIFIED-OBS |
| Private vulnerability reporting | enabled | VERIFIED-OBS |
| Labels | 36 | VERIFIED-OBS |
| Milestones | 6 (M0–M5) | VERIFIED-OBS |

### Ruleset `main-protection` (id 29192522)

| Rule | Configuration | Grade |
|---|---|---|
| Target | default branch (`~DEFAULT_BRANCH`) | VERIFIED-OBS |
| Enforcement | active | VERIFIED-OBS |
| Deletion | blocked | VERIFIED-OBS |
| Non-fast-forward | blocked | VERIFIED-OBS |
| Pull request | 1 approving review; stale reviews dismissed; thread resolution required | VERIFIED-OBS |
| Required checks | `verify`, `security`, `analyze`; strict up-to-date policy | VERIFIED-OBS |
| Bypass | RepositoryRole admin, always (owner account) | VERIFIED-OBS |

**Latest CI evidence:** the `ci`, `security`, and `codeql` runs for the Phase 0 evidence commit `aef87af6` all completed successfully. A docs-only follow-up updates this line. `ci` runs the naming guard, docs check, shell syntax, and no-license check. `security` runs Gitleaks 8.30.1 with a verified checksum. `codeql` scans the 3 GitHub Actions workflow files and uploads results.

**Review limitation.** The owner account is the only reviewer and the agent uses that account. The ruleset requires one approval; the agent cannot self-approve. `gh pr merge --admin` is available through the admin bypass. Phase 1 must choose the review workflow (D6).

**Project board.** GitHub Projects v2 creation returned `INSUFFICIENT_SCOPES` because the token lacks `read:project`/`project`. The classic project endpoint returns 404. The source-controlled fallback is `docs/PROJECT-BOARD.md`. Creating the live board needs `gh auth refresh -s project` by the owner (D4).

---

## 2. Documents and ADRs

**Ten ADRs are written and accepted:**

| ADR | Title |
|---|---|
| 0001 | Public repository on GitHub Free |
| 0002 | Monorepo, runtime, and toolchain |
| 0003 | Deployment topology on `myai` |
| 0004 | Storage and playback protection |
| 0005 | Data model and entitlement ledger |
| 0006 | Identity, sessions, and consent |
| 0007 | Content pipeline and delivery ladder |
| 0008 | Android distribution, signing, and updates |
| 0009 | Observability, backups, and disk floor |
| 0010 | Rights, privacy, and legal posture |

Also present: `AGENTS.md`, `docs/STATE.md`, `docs/specs/0001-update-system.md`, `docs/specs/0002-rights-privacy-consent.md`, `docs/runbooks/cold-start.md`, `docs/verification/TEMPLATE.md`, `docs/security/signing-key.md`, and the legal drafts/counsel questions under `docs/legal/`.

**Owner rulings reflected:** public repository, no license file, full access, open-age registration with a disabled guardian seam, R2 free tier, `pro.ahmedsaleh.drpargal`, deferred Android registration, normal/essential in-app updates, rights/privacy/terms/refund/consent/data-rights requirements, Arabic-first RTL, Brevo, and monthly restore drill.

---

## 3. Kill-test results

### K1 — Object storage and presigned URLs

**Environment:** Cloudflare R2, bucket `dpa-sources` (private), CORS for `https://app.ahmedsaleh.pro` and `http://localhost:5173`.

| Criterion | Observed | Verdict |
|---|---|---|
| Presigned PUT 100 MB | HTTP 200; 6.084 s; TTFB 0.031 s → ~16.4 MB/s | PASS |
| Presigned GET 100 MB | HTTP 200; 1.672 s; TTFB 0.292 s → ~62.7 MB/s | PASS |
| Presigned GET 10 MB | HTTP 200; 0.684 s; TTFB 0.340 s → ~15.3 MB/s | PASS |
| Expired URL | HTTP 403 | PASS |
| CORS preflight | HTTP 204; origin/methods/headers correct | PASS |
| Multipart resume | 3 × 5 MiB parts, pause between parts, complete; 15,728,640 bytes = expected | PASS |
| 3 Egyptian networks | **BLOCKED** — no phone bridge, no adb device | NOT RUN |

**Defect found and fixed:** the first presigned PUT failed with `SignatureDoesNotMatch` because `ContentType` was signed but the test client did not send it. Removing the signed content type fixed it. This is a test-harness defect, not an R2 defect; production upload will use multipart presigned URLs without signed content type.

**Verdict:** PARTIAL PASS. The storage API works from the server vantage. The Egyptian-network leg is **UNKNOWN** and needs an owner-assisted run (D2).

### K2 — Transcode benchmark

**Envelope:** 3.5 CPU / 4 GB, one job at a time; host ffmpeg 8.0.1, libx264 `veryfast`; VMAF measured with managed ffmpeg 9.0.1 (libvmaf).

**Fixture A:** 30 min, 1920×1080, 30 fps, testsrc2 + text overlay + 440 Hz.

| Rung | Wall | Peak RSS | Output | Segments |
|---|---|---|---|---|
| 360p / 600 kbps | 2:20.37 | 213 MB | 170 MB | 300 |
| 480p / 1,200 kbps | 2:59.85 | 238 MB | 301 MB | 300 |
| 720p / 2,500 kbps | 4:43.03 | 312 MB | 586 MB | 300 |
| 1080p / 4,500 kbps | 7:20.26 | 466 MB | 1.1 GB | 300 |
| **Total** | **17:22** | **466 MB** | **2.16 GB** | **1,200** |

| Quality check | Observed | Criterion | Verdict |
|---|---|---|---|
| VMAF 1080p | **93.96** | ≥93 | PASS |
| VMAF 720p | **96.78** | ≥85 | PASS |
| 720p text legibility | Heading, sentence, three list items all readable | yes | PASS |
| Output vs estimate | 2.16 GB vs ~2.10 GB (+2.9%) | ≤10% | PASS |
| ffmpeg errors | zero | zero | PASS |

**Fixture C:** 20 min, 3840×2160, testsrc2 + text overlay.

| Rung | Wall | Peak RSS | Output | Segments |
|---|---|---|---|---|
| 2160p / 14,000 kbps | 19:31.18 | 1,452 MB | 2.1 GB | 200 |
| 1440p / 8,000 kbps | 10:29.08 | 906 MB | 1.2 GB | 200 |

**Verdict:** PASS for the launch ladder. The 1080p full ladder is inside the 45-minute and 3.5 GB envelope, and quality/text pass. The 4K path is **capacity-gated**: 2160p is ~1.0× realtime on a worst-case noisy source; a 5-hour 4K master would take roughly 5 hours for the 2160p rung alone. The host can run it as an overnight/dedicated-worker job, not as a routine upload.

### K3 — Player proof

**Stream:** 30 min, 720p, 300 × 6 s AES-128 segments; segments/key in R2 `dpa-artifacts/k3/720/`; short-lived presigned URLs; real HLS, not a short sample.

**App:** Expo SDK 58.1.2, RN 0.88.2, `expo-video` 58.0.14, `expo-screen-capture`; package `pro.ahmedsaleh.drpargal.k3spike`; throwaway spike outside the repository.

**Target:** Android 14 / API 34 emulator `bergel-api34`, x86_64, 2 GB RAM.

| Check | Observed | Verdict |
|---|---|---|
| ExoPlayer/Media3 | `AndroidXMedia3/1.9.1`, `emu64xa`, SDK 34 | PASS |
| Media session | `ExpoVideoBasicMediaSession`, active | PASS |
| Playback | `PLAYING(3)`, position **13.418 s → 25.565 s in 8 s** | PASS |
| Pause | `PAUSED(2)` at 35.127 s | PASS |
| Resume | `PLAYING(3)` at 38.178 s | PASS |
| Seek | fast-forward moved 43.621 s → 64.099 s (+20.5 s) | PASS |
| UI status | `readyToPlay`; watermark `student@example.com · K3 proof` present | PASS |
| FLAG_SECURE | `adb exec-out screencap -p` produced a **0-byte** file | PASS |
| 30 min stability | **10:25 continuous**, position 625.411 s, no playback error; full 30 min not completed | PARTIAL |
| First frame on 4G | emulator on host network | UNKNOWN |
| Expired playback token | not tested | UNKNOWN |
| Second device / lease | no API lease in the spike | UNKNOWN |
| Physical low-end/mid-range devices | unavailable; phone bridge down | BLOCKED |

**Verdict:** PASS on the emulator for codec, AES-128 decryption, key fetch, playback, pause/resume, seek, watermark, and FLAG_SECURE. Physical-device, 4G, token-expiry, and lease behavior remain **UNKNOWN** and need D3.

**Final playback position:** `PLAYING(3)` at **625.411 s (10 min 25 s)**, buffered 678.033 s, speed 1.0. No `PlaybackException`, `LoadError`, or HTTP data-source error appeared. The full 30 minutes was not completed; 30-minute stability is **not fully verified**, while 10:25 continuous is.

### K4 — Signing key

| Item | Value |
|---|---|
| Application ID | `pro.ahmedsaleh.drpargal` |
| Key | RSA 4096 |
| Validity | 10,000 days; 2026-12-10 → 2054-04-27 |
| Alias | `drpargal` |
| Certificate SHA-256 | `B0:42:FD:DD:D2:02:E7:1F:BB:8D:DA:96:AD:D3:F9:95:B6:06:84:CF:20:F9:B1:4F:CF:6B:A1:BB:AF:DB:89:01` |
| Certificate SHA-1 | `5B:82:22:CF:1D:D4:B6:2E:4D:03:F1:59:9E:AD:0A:8C:BF:B6:74:3F` |
| Encrypted keystore | `/etc/dr-pargal/keys/drpargal-release.p12.enc`, 0600, AES-256-CBC/PBKDF2 600k |
| Encrypted keystore SHA-256 | `c46fa86600786869d6641261cac0d27f050cc2c2ab01d2217b4a41d9e1fcbb46` |
| Off-host copy | R2 `dpa-backup/signing/drpargal-release.p12.enc` |
| Owner transfer copy | `/root/.hermes/custody/dr-pargal-signing/drpargal-release.p12.enc`, 0600 |
| Passphrase | `/etc/dr-pargal/secrets/signing.env`, 0600; owner copy pending |
| Offline copies | **pending owner action** (two copies required) |
| Release signed | none |
| Android registration | **deferred by owner ruling; no fee spent** |

**Custody confirmation:** generated once, encrypted at rest, not in the repository, one off-host encrypted copy, one owner-transfer copy, public fingerprint recorded. The two offline copies and the owner passphrase copy are not yet confirmed; D5 closes that.

---

## 4. Baseline load and disk

### Initial baseline (before tests)

| Metric | Value | Grade |
|---|---|---|
| Root disk | 156 GiB, 74 GiB used, **77 GiB free (49%)** | VERIFIED-OBS |
| Load average | 0.29 / 0.29 / 0.24 | VERIFIED-OBS |
| RAM | 2,957 MiB used of 15,430 MiB; 12,472 MiB available | VERIFIED-OBS |
| Swap | 207 MiB used of 4,095 MiB | VERIFIED-OBS |
| systemd services | 31 running | VERIFIED-OBS |
| Docker containers | 7 (frozen `bergel-*` stack) | VERIFIED-OBS |
| Docker images | 18 total (9 active, 9 inactive; 15.4 GB; 11.4 GB reclaimable) | VERIFIED-OBS |
| TCP listeners | 28 = 26 loopback + 2 SSH | VERIFIED-OBS |

### Disk floor and alert

The guard is installed at `/usr/local/sbin/drpargal-disk-guard`, with `drpargal-disk-guard.service` and `drpargal-disk-guard.timer` every 15 minutes. It warns at **70% used** (≈46 GiB free) and marks critical at **80% used** (≈31 GiB free), writing to the journal and `/srv/dr-pargal/ALERT_DISK`.

- Normal run: `level=OK used=52% free=73G`.
- Forced `DPA_DISK_TEST_PERCENT=85`: `level=CRITICAL`, alert file written.
- Normal re-run cleared the alert.
- Timer: active; next run scheduled.

### Post-test idle baseline

Measured after the emulator, Metro, and Gradle runs were stopped, with the frozen `bergel-*` stack still running.

| Metric | Value | Grade |
|---|---|---|
| Time | 2026-12-10 15:57 EET | VERIFIED-OBS |
| Load average | 1.21 / 4.12 / 5.43 (settling from the build) | VERIFIED-OBS |
| RAM | 1,976 MiB used of 15,430 MiB; 13,454 MiB available | VERIFIED-OBS |
| Swap | 1,364 MiB used of 4,095 MiB (build/test residue) | VERIFIED-OBS |
| Root disk | 156 GiB, 77 GiB used, **74 GiB free (52%)** | VERIFIED-OBS |
| systemd services | 31 running | VERIFIED-OBS |
| Docker containers | 7 (`bergel-*`) | VERIFIED-OBS |
| TCP listeners | 28 = 26 loopback + 2 SSH | VERIFIED-OBS |
| Frozen-stack memory | ~133 MB total across 7 containers | VERIFIED-OBS |
| Frozen-stack CPU snapshot | `bergel-studio` 9.11%, `bergel-auth` 3.63%, others <1% | VERIFIED-OBS |

The swap figure is cumulative from the Gradle/emulator work, not a leak found in the application. It should be watched in Phase 1; the disk and RAM floors are stable.

**Frozen-stack load:** the `bergel-*` stack was observed read-only and was not stopped or changed. Its resident load is part of the baseline above.

---

## 5. Counts reconciled

| Count | Rows | Total | Grade |
|---|---|---|---|
| GitHub repos on account | 11 private + 3 public | **14** | VERIFIED-OBS |
| Enabled skills | 10 hub + 44 builtin + 82 local | **136** (of 141 files; 5 gated: 4 macOS, 1 kanban) | VERIFIED-OBS |
| TCP listeners | 26 loopback + 2 SSH | **28** | VERIFIED-OBS |
| Docker images | 9 active + 9 inactive | **18** | VERIFIED-OBS |
| ADRs | 0001–0010 | **10** | VERIFIED-OBS |
| Labels | created | **36** | VERIFIED-OBS |
| Milestones | M0–M5 | **6** | VERIFIED-OBS |
| Tracked files | `git ls-files` | **70** at evidence capture | VERIFIED-OBS |
| Commits | `git rev-list --count HEAD` | **5** at final capture | VERIFIED-OBS |
| R2 buckets | 4 project + 1 pre-existing | **5** | VERIFIED-OBS |
| K3 segments | 300 × 6 s = 30 min | **300** | VERIFIED-OBS |
| 4K 2160p segments | 200 × 6 s = 20 min | **200** | VERIFIED-OBS |
| 1080p ladder segments | 300 per rung × 4 | **1,200** | VERIFIED-OBS |

---

## 6. What is blocked, and why

| # | Item | Status | What closes it |
|---|---|---|---|
| 1 | K1 Egyptian-network leg | **BLOCKED** | The phone reverse bridge is down (`127.0.0.1:2222` absent) and `adb devices` has no physical device. Run one presigned PUT/GET from an Egyptian phone; 5 minutes. |
| 2 | K3 physical-device, 4G, token expiry, lease | **BLOCKED / UNKNOWN** | Start the phone bridge or attach a low-end and mid-range Android device. Emulator does not prove hardware decode or 4G. |
| 3 | GitHub Projects v2 board | **BLOCKED** | Token lacks `project` scope. Owner runs `gh auth refresh -s project`, then the board can be created. Source-controlled fallback exists. |
| 4 | Two offline signing-key copies | **PENDING OWNER** | Copy the encrypted keystore and passphrase record to two offline media; record the action in `docs/security/signing-key.md`. |
| 5 | Required-review workflow | **DECISION** | Single owner account: either the owner approves each PR or the agent uses the admin bypass with a recorded reason. |
| 6 | 4K full ladder | **CAPACITY-GATED** | Launch on the 1080p ladder; 4K remains an overnight/dedicated-worker path. No purchase now. |

---

## 7. Decisions for Phase 1

| # | Decision | Recommendation | Approval authorizes | Does not authorize |
|---|---|---|---|---|
| **D1** | Authorize Phase 1 foundation | **Approve.** Build monorepo skeleton, auth, entitlement ledger, staging compose, backups, monitoring, API contract. | Project code, project-local tool installs, staging containers/DB, project R2 usage | Production launch, public ingress for students, payment charging, other projects |
| **D2** | K1 Egyptian leg | Run one 5-minute phone test before Phase 2 content acceptance. | A one-time presigned PUT/GET from the owner’s Egyptian connection | A new CDN/provider purchase |
| **D3** | K3 physical device | Connect one Android device (or the phone bridge) before Phase 3 player acceptance. | Device test; no app-store account | Google Play registration or fees |
| **D4** | Projects v2 board | Owner runs `gh auth refresh -s project` once; then create the live board. | Token scope refresh; board creation | Any repo permission change beyond the existing owner account |
| **D5** | Offline signing-key copies | Copy the encrypted keystore + passphrase record to two offline media and record the date. | Two offline copies; custody record update | Regenerating the key; signing releases in CI |
| **D6** | Review workflow | Owner approves PRs touching protected paths (`infra/`, `migrations/`, `.github/`, `docs/adr/`, `docs/security/`); agent may admin-merge docs/CI-only PRs with the reason recorded. | The chosen PR review routine | Weakening the ruleset or removing required checks |
| **D7** | 4K capacity | Accept the capacity gate for launch; revisit a dedicated worker only after revenue. | Launch on 1080p ladder; 4K as overnight job | Buying a transcode worker now |

---

## 8. What Phase 1 will do (if D1 is approved)

- Monorepo application skeleton: `apps/mobile`, `apps/admin`, `apps/site`, `services/api`, `services/worker`, `packages/{contracts,db,core,config}`.
- PostgreSQL 18.7 + Drizzle migrations + pg-boss; no Redis in v1.
- Auth: register/verify/login/refresh, Argon2id, device binding, consent record, data-rights admin workflow.
- Entitlement ledger with idempotency; manual transfer lane; Paymob integration prepared behind a feature flag.
- API contract + generated clients; contract/migration/naming/security CI gates.
- Staging compose on loopback; backup timer + restore drill; health + disk alerts; external uptime check.
- No production ingress, no student data, no charging.

---

## 9. Evidence commands

```bash
gh api repos/AhmedFayala/dr-pargal-academy --jq '{visibility,default_branch,security_and_analysis}'
gh api repos/AhmedFayala/dr-pargal-academy/rulesets/29192522
gh api repos/AhmedFayala/dr-pargal-academy/actions/permissions
gh api repos/AhmedFayala/dr-pargal-academy/code-scanning/alerts --jq 'length'
gh run list -R AhmedFayala/dr-pargal-academy --limit 5
git -C /root/workspace/Projects/dr-pargal-academy rev-list --count HEAD
find /root/workspace/Projects/dr-pargal-academy/docs/adr -maxdepth 1 -name '0*.md' | wc -l
stat -c '%a %U:%G %s %n' /etc/dr-pargal/keys/drpargal-release.p12.enc /etc/dr-pargal/secrets/signing.env
sha256sum /etc/dr-pargal/keys/drpargal-release.p12.enc /root/.hermes/custody/dr-pargal-signing/drpargal-release.p12.enc
systemctl is-active drpargal-disk-guard.timer
adb shell dumpsys media_session | grep -A12 -i k3spike
adb exec-out screencap -p > /tmp/k3.png; ls -l /tmp/k3.png
```

**End of Phase 0 gate report.** No production launch, no public ingress for students, no payment charging, no other project touched. Phase 1 begins only on D1 approval.
