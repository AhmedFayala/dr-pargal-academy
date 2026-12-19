# Increment B1 — app config and update-gate runtime

**Date/time:** 2026-12-19 (Africa/Cairo)
**Assignment:** student Android app programme — S0 then B1, nothing beyond.
**Starting main:** `64f2d9c4bc35cca7292153e59654a18a11dc7f9a`
**Starting staging:** tag `staging-2026.12.18.4` → `9516a5f4b9bd1e015c65136ad3c1793f7c53ee15`
**Branch:** `feat/b1-app-config-gate`

## 1. Partner checkpoint — recorded before any product code

### 1.1 S0 measurement method — agree, with conditions; S0 is blocked

Agements:

- The proof is a scratch harness on a **physical low-end device**; no emulator or
  host/software-raster number may stand in for device evidence. The D1 glass cost
  (33.2 ms p95 glass vs 16.7 ms opaque at 1024 px) was a desktop software-raster
  measurement (`docs/design/D1-DESIGN-SYSTEM-2026-12-12.md`) and is not a phone
  measurement.
- Per mode, run the 320 ms bottom-bar travel **interleaved** opaque/glass, at least
  five runs each, on a 60 Hz target, and read frame timestamps from the platform
  (`dumpsys gfxinfo <pkg> framestats` or a Perfetto trace), never screenshots.
  Record p50/p95/p99 frame time, surfaces >33.3 ms, worst frame, thermal status and
  battery state per run, plus device model, Android API, SoC, RAM class, refresh rate.
- The other four probes are independent receipts: AES-128 key fetch through the
  player with the authenticated header, `FLAG_SECURE` + watermark capture attempt,
  background pause with PiP off, and a signed-bundle apply/rollback dry run using a
  scratch signing key (never the APK key, never product code).

Objection recorded:

- One low-end model is one data point; a pass opens the gate on that device class
  only. The runtime per-device predicate below is still required so an unmeasured
  low-end phone stays opaque.

### 1.2 Opaque-first gate thresholds — agree with opaque-first; propose the numbers

The owner's ruling (opaque first; real glass only after a measured low-end device
gate) leaves the numeric trigger implicit. Proposed and applied as the gate:

Glass is enabled only when **all** hold:

1. API ≥ 31 (`RenderEffect` available).
2. `ActivityManager.isLowRamDevice() == false`.
3. Battery saver off and the app's "reduce transparency" setting off.
4. On the measured 320 ms travel: p95 ≤ 16.7 ms, p99 ≤ 33 ms, at most 2 frames
   > 33.3 ms per run, no frame > 50 ms, in 5 of 5 repeated runs, with thermal
   status none/light.
5. Contrast remains within the D1 glass pairs (worst text 5.33:1 light / 6.01:1 dark)
   and no text sits on `track` or a primary control.

Rejected alternatives: "no worse than opaque" alone (an opaque baseline can jank for
unrelated reasons and let glass pass); average FPS (hides jank — D1 uses percentiles
and jank counts); a fixed device allowlist (ages badly and cannot measure the long
tail).

### 1.3 B1 contract shape — agree with scope; four points settled

Agreed: `GET /v1/app/config` reads one **latest active release row** from
`app_releases` by `max(version_code)` for `platform = 'android'`, exposes the
minimum, latest, essential, APK URL and SHA-256 truth, adds maintenance, message
and release notes, reconciles names with spec 0001, regenerates the contract
artifacts. No bundle mechanism, no admin UI, no other endpoint.

Settled points (evidence in `packages/contracts/src/app-config.ts`,
`docs/specs/0001-update-system.md`, `packages/db/migrations/0000…:8-27`):

1. **`essential` is operative, not decorative.** The latest active row's
   `essential` flag is returned, and `updateRequired` is true when
   `current < minVersionCode` **or** (`essential` and `current < latestVersionCode`);
   `updateAvailable` is `current < latestVersionCode` and not required. Otherwise
   an essential release above the floor would silently be a normal Update/Later
   popup and the column would be dead data. Rejected: descriptive-only flag.
2. **`message` is localized**: `null` or `{ "ar": string, "en": string }` (1–500
   each), returned only while `maintenance` is true. A single-language server string
   was rejected: the app is bilingual by owner ruling and one half of students
   would get an untranslated notice.
3. **Names follow spec 0001**: `downloadUrl` → `apkUrl`; add `releaseNotesUrl`
   (nullable, new nullable `app_releases.release_notes_url`, migration `0012`),
   top-level `maintenance: boolean` and `message`. The `versionGate` nesting stays
   (it groups the release truth; no consumer exists to justify flattening — KI-21).
   Rejected: deriving a notes URL from `versionName` (would invent a page that
   does not exist).
4. **Truth sources for the existing contract fields**: `maintenance`/`message` read
   `app_config` key `maintenance` (`{"enabled": boolean, "message": ...}`; absent
   row = off; a malformed row fails loudly as 500); `consent` reads the current
   effective `terms` policy from `consent_policies` and is **nullable** (staging
   carries 0 consent policies today; the update gate must not break on legal copy);
   `features.minorsEnabled` stays `false` per the owner ruling (guardian seam
   disabled).

Error and limit semantics: 200 with the gate; `400 VALIDATION_ERROR` (strict query:
`versionCode` 1..2,100,000,000 and `platform=android`); `404 NOT_FOUND` when no
active release exists (the app treats it like an unavailable config and keeps its
cached config); `429 RATE_LIMITED` through the shared 400/s bucket and a dedicated
per-IP GCRA policy `appConfigIp` (600/min, burst 300); `500 INTERNAL_ERROR`.
Spec 0001 is rewritten to this exact contract, including that the app sends only
`versionCode` and `platform` (not `versionName` or a device id: the endpoint is
unauthenticated and returns no student data).

## 2. S0 — blocked, no simulated evidence

The S0 device proof could not run. The receipt is in
`docs/verification/STUDENT-APP-S0.md`; nothing was simulated and no product code
was written for S0. B1 continued as the assignment directs.

## 3. B1 implementation — filled during execution

_(pending)_
