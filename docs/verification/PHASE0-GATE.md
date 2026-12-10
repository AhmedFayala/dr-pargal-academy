# Phase 0 Gate Report

**Status:** in progress — final report will be completed after K2/K3 and the Phase 0 commit.
**Date:** 2026-12-10 (Africa/Cairo).

## 1. Repository

- URL: https://github.com/AhmedFayala/dr-pargal-academy
- Visibility: public.
- Ruleset: `main-protection`, id 29192522.
- Required checks: `verify`, `security`, `analyze`.
- Review: 1 approving review; admin bypass for emergency recovery.
- Secret scanning: enabled; push protection: enabled.
- Code scanning: CodeQL `actions` workflow; alerts `[]`.
- Dependabot: alerts + security updates enabled; Actions ecosystem only in Phase 0.
- Labels: 36; milestones: 6.
- Project board: **BLOCKED** on token `project` scope; source-controlled fallback in `docs/PROJECT-BOARD.md`.

## 2. Documents

- `AGENTS.md`, `docs/STATE.md`, ADRs 0001–0010, specs 0001–0002, cold-start runbook, verification template, signing-key record, legal drafts and counsel questions.

## 3. K1 — Storage

- Local: PUT/GET/CORS/expiry/multipart pass.
- Egyptian networks: **BLOCKED** (no phone bridge, no adb device). UNKNOWN.

## 4. K2 — Transcode

- 1080p full ladder: PASS (17:22, 466 MB peak, VMAF 93.96/96.78, text legible).
- 4K: in progress.

## 5. K3 — Player

- In progress.
- Prior emulator AES-128 observation exists; physical devices currently unavailable.

## 6. K4 — Signing key

- Generated; SHA-256 `B0:42:FD:DD:D2:02:E7:1F:BB:8D:DA:96:AD:D3:F9:95:B6:06:84:CF:20:F9:B1:4F:CF:6B:A1:BB:AF:DB:89:01`.
- Registration deferred by owner ruling.
- Offline copies pending owner action.

## 7. Baseline

- Disk 74 GiB used / 77 GiB free at Phase 0 start; 52% used at disk-guard install; warning 70%, critical 80%.
- Load 0.29/0.29/0.24; 2,957 MiB RAM used; 31 systemd services; 7 containers; 18 images; 28 listeners.
- Disk guard installed and tested.

## 8. Counts

| Count | Rows | Total |
|---|---|---|
| Repositories | 11 private + 3 public | 14 |
| Skills | 10 hub + 44 builtin + 82 local | 136 enabled of 141 files (5 gated) |
| TCP listeners | 26 loopback + 2 SSH | 28 |
| Docker images | 9 active + 9 inactive | 18 |
| ADRs | 0001–0010 | 10 |
| Labels | created | 36 |
| Milestones | M0–M5 | 6 |

## 9. Decisions for Phase 1

Pending final report.
