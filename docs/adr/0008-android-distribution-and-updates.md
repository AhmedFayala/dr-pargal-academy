# ADR-0008: Android distribution, signing, and updates

**Status:** Accepted — owner ruling, 2026-12-10
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

The app is Android-only v1, distributed as a direct APK from `get.ahmedsaleh.pro`. Google Play is not used. The owner requires a mandatory in-app update system and ruled that Android developer registration is deferred until after launch.

## Decision

- Application ID: `pro.ahmedsaleh.drpargal`. It is immutable after the first public release.
- One signing key generated once: RSA 4096, validity ≥10,000 days, alias `drpargal`. Encrypted at rest; two offline copies; fingerprint in `docs/security/signing-key.md`; never signed in CI.
- Direct APK download from R2 `dpa-artifacts` on `get.ahmedsaleh.pro`, with a `latest.json` containing `versionCode`, `versionName`, `sha256`, `url`, and `minVersionCode`.
- The app checks `GET /v1/app/config` on open and resume:
  - **Normal update:** popup with Update and Later. Later dismisses and the app continues.
  - **Essential update:** blocking screen; the app does not work until updated.
- The server controls `minVersionCode` (essential floor) and `latestVersionCode` (normal update).
- No OTA JavaScript updates. A new binary is required for a new version.
- Android developer registration is deferred by owner ruling; the owner accepts a possible package/key change and full reinstall. The 2027 verification wave remains a known post-launch risk.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Google Play in v1 | Store cut, review, account overhead |
| EAS Build cloud | Cloud dependency and cross-border processor; local Gradle builds work |
| OTA JS updates | Bypasses the APK signing/update model and complicates version control |
| Multiple signing keys | Impossible to update a package across keys |

## Consequences

- Key loss is unrecoverable; custody is the highest-severity operational control.
- A bad APK cannot be downgraded; only a higher `versionCode` can replace it. Server-side feature flags and a tested release process are the mitigation.
- Deferred registration may force a package/key change later; the cost is a full reinstall for the existing base.

## Evidence

- Owner ruling 2026-12-10.
- Android developer verification: protections began 2026-09-30 in select countries, global in 2027; limited distribution capped at 50 devices.
