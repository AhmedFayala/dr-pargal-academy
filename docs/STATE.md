# Project State

**Phase:** 0 — proof, inventory, and paper.

**Last updated:** 2026-12-10 (Africa/Cairo).

**Deployed application:** none. No production service exists.

**Repository:** https://github.com/AhmedFayala/dr-pargal-academy (public).

## Current facts

| Fact | Value | Verified |
|---|---|---|
| Host | `MyAi`, Ubuntu 26.04.1 LTS, kernel 7.0.0-43, 8 vCPU, 15,430 MiB RAM, 77 GiB free | 2026-12-10 |
| Docker | 29.9.1, Compose 5.6.0, cgroup v2 | 2026-12-10 |
| R2 buckets | `dpa-sources`, `dpa-media`, `dpa-artifacts`, `dpa-backup` | 2026-12-10 |
| Domain | `ahmedsaleh.pro` on Cloudflare; `app`, `academy`, `media`, `get` reserved for this project | 2026-12-10 |
| Android package | `pro.ahmedsaleh.drpargal` (no APK yet) | 2026-12-10 |
| Signing key | RSA 4096; SHA-256 `B0:42:FD:DD:D2:02:E7:1F:BB:8D:DA:96:AD:D3:F9:95:B6:06:84:CF:20:F9:B1:4F:CF:6B:A1:BB:AF:DB:89:01` | 2026-12-10 |
| Repository settings | Public; ruleset `main-protection` id 29192522; required checks `verify`, `security`, `analyze`; 1 review; no force push/deletion | 2026-12-10 |
| Secret scanning | Enabled + push protection enabled | 2026-12-10 |
| Code scanning | CodeQL workflow `actions` passes; alerts API returns `[]` | 2026-12-10 |
| Dependabot | Alerts + security updates enabled; Actions ecosystem only in Phase 0 | 2026-12-10 |
| Project board | **Blocked**: token lacks `project` scope; source-controlled fallback in `docs/PROJECT-BOARD.md` | 2026-12-10 |
| Google Play / ADV | Not registered; deferred by owner ruling | 2026-12-10 |
| Production ingress | None. No public hostname for this project is live. | 2026-12-10 |

## Phase 0 open items

- [x] Public repository created.
- [x] Ruleset on `main` with required checks and review.
- [x] Secret scanning, push protection, code scanning, Dependabot verified.
- [x] AGENTS.md, ADRs 0001–0010, specs, verification templates.
- [x] K1 storage test: local PUT/GET/CORS/expiry/multipart pass; Egyptian-network leg blocked pending a phone/owner vantage.
- [ ] K2 transcode benchmark: 1080p ladder + VMAF pass; 4K fixture/transcode running.
- [ ] K3 player proof (emulator + physical devices).
- [x] K4 reduced to key generation + fingerprint; ADV registration deferred.
- [x] Baseline load/disk floor and disk alert installed and tested.
- [ ] Phase 0 gate report.

## Next actions

1. Finish repository settings and push the Phase 0 skeleton.
2. Generate the signing key and record the fingerprint.
3. Run K2 and K3; record pass/fail against the pre-written criteria.
4. Install and test the disk guard; record the baseline.
5. Write the Phase 0 gate report and stop.

## Known issues

- No physical Android device is attached to this host (`adb devices` empty) and the phone reverse bridge is down (`127.0.0.1:2222` absent). K3 physical-device proof is blocked until the owner starts the bridge or provides a device.
- The Egyptian-network leg of K1 cannot be run from Amsterdam; it needs an Egyptian vantage.
- Android developer registration is deferred by owner ruling; the 2027 verification wave remains a known post-launch risk.
- GitHub Projects v2 creation is blocked by the token's missing `project` scope; `gh auth refresh -s project` is an owner action. A source-controlled board is in `docs/PROJECT-BOARD.md`.
- Two offline signing-key copies require owner action; the encrypted transfer copy is prepared.
