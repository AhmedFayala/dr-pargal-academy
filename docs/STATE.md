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
| Signing key | Phase 0 generation in progress; fingerprint recorded in `docs/security/signing-key.md` | pending |
| Google Play / ADV | Not registered; deferred by owner ruling | 2026-12-10 |
| Production ingress | None. No public hostname for this project is live. | 2026-12-10 |

## Phase 0 open items

- [x] Public repository created.
- [ ] Ruleset on `main` with required checks and review.
- [ ] Secret scanning, push protection, code scanning, Dependabot verified.
- [ ] AGENTS.md, ADRs 0001–0010, specs, verification templates.
- [ ] K1 storage test: local leg passed; Egyptian-network leg blocked pending a phone/owner vantage.
- [ ] K2 transcode benchmark.
- [ ] K3 player proof (emulator + physical devices).
- [ ] K4 reduced to key generation + fingerprint; ADV registration deferred.
- [ ] Baseline load/disk floor and disk alert.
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
