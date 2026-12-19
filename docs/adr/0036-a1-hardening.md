# ADR-0036: A1 hardening — fail-closed consent and release base URL, hardware back map, session generation, adopted scoop geometry

**Status:** Accepted — owner assignment 2026-12-20 (A1 hardening close-out)
**Date:** 2026-12-20
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

PR #88 delivered the student Android app shell. An independent line-by-line review found seven
high defects and listed cheap medium defects: stale session writes after sign-out or account
switch, consent fail-open and no recheck, no Android hardware-back handling, terminal pagination
cursors resurrected by `??`, blank boot-failure states, a bottom-bar geometry that deviated from
the owner's adopted specification, and a release build silently falling back to the cleartext
emulator API host with platform permissions not declared or blocked. The medium list covered
Sheet RTL, TextInput font ceiling and bidi isolation, update-sheet visibility/persistence, native
OTP paste grammar, dishonest auth copy, mock content/pagination and the test-count record.

The owner ruled the bottom-bar specification explicitly: scoop = quarter segment + 12dp with
smooth falloff; lens = quarter segment − 8dp wide by 60dp high radius 22dp rendered as a lens
element; active destination 5dp lower; bronze indicator 14×3dp; travel widening 8dp; settle
applied; interruption retargets from the current position; the corner clamp protecting the 28dp
corner radius stays.

## Decision

1. **Session staleness (H1):** a monotonic `generation` ticket increments on every identity
   transition. `adopt()` rejects a stale ticket before and after persistence; an in-flight refresh
   cannot adopt, expire or emit against a newer generation, and its `finally` clears `inflight`
   only when it still owns it. Covers sign-out, account switch, restore and expiry uniformly.
2. **Consent policy (H2):** one pure `checkConsent` returns `granted`, `required`, `offline`, or
   `error` (session errors keep routing to session-expired/reconnect). Transport `offline` keeps
   the shell usable and retries on foreground resume and a bounded foreground timer; a non-offline
   failure fails closed to a truthful retry/sign-out screen; an authoritative `required` result
   gates on entry and dispatches `consent_required` on any foreground resume. A terms update
   mid-session can therefore gate; an offline student is never trapped on a gate they cannot
   satisfy.
3. **Hardware back (H3):** a pure `backDecision` table covers every route and is consumed by one
   `BackHandler` subscription in `App`. Course detail closes to Courses; auth steps follow their
   visible back target; verify returns to register; device-limit and device-manage return to
   sign-in (device-manage also clears the scoped token through `device_done`); shell non-home tabs
   return to Home; `consent_gate` consumes back (no bypass, explicit Sign out only); root surfaces
   let Android background the app.
4. **Pagination (H4):** cursor state distinguishes unset (`undefined`) from exhausted (`null`) in
   Courses and Subscription history; a terminal page removes the load-more control and duplicate
   rows cannot append.
5. **Boot truthfulness (H5):** the font error, boot-sequence rejection and splash null-window are
   removed; failures land on `BootErrorScreen` with Retry (remounting the boot attempt), and the
   splash gate renders its loading surface instead of `null` on a ready decision.
6. **Scoop bar geometry (H6):** `scoopWidth = segment + 12`, `lensWidth = segment − 8`,
   `lensHeight = 60`, `lensRadius = 22`, rendered as a `primary-soft` rounded lens element whose
   top aligns with the 11dp scoop floor plus the 5dp active offset (inside the 72dp bar and
   containing icon, label and 14×3 bronze indicator); travel widens 8dp, settle applies to lens
   and pocket, interruption retargets from the current frame anchor. The corner clamp stays on the
   **scoop path** so the notch cannot cut the 28dp corner arcs. The lens keeps its full
   `segment − 8` width at edge destinations: at 393dp it is 81.5dp wide, 4dp inset, 60dp high
   with 22dp radius and top 11dp, which lies inside the bar's 28dp corner arcs (no protrusion);
   the old width cap is deleted and tests assert both facts.
7. **Release API host and permissions (H7):** production builds without `EXPO_PUBLIC_API_BASE_URL`
   embed `null` (never the emulator default), and `runtimeApiBaseUrlFrom` throws at boot before an
   API client exists; a production config that supplies a non-HTTPS or loopback/emulator URL
   throws during config evaluation. `app.json` declares only `android.permission.INTERNET` and
   blocks the eight unused permissions merged from templates/libraries. The release merged
   manifest contains only INTERNET plus the AndroidX self-defined
   `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` (no OS capability); the debug merged manifest keeps
   only the Expo/RN debug-template `SYSTEM_ALERT_WINDOW` dev-support permission, never present in
   release.
8. **Medium findings (M1–M8):** Sheet modal sets `direction: ui.dir`; TextInput enforces the 1.3
   font-scale ceiling and email/password use LTR isolation; the update sheet shows only on shell
   and course detail and dismissal is persisted per version in kv; native OTP input routes any
   multi-character/grouped change through `parseOtpText` while manual single-character typing
   never auto-submits; resend errors map truthfully and the device-limit action says "Sign in
   again for a new code"; mock courses/lessons are synthetic Psychiatry, Neuroscience and
   Behavioral Science content and pagination honours `limit` including the locked course; the
   638/80 baseline was verified exact against source and the new absolute count is published.

The initial checkpoint proposed build-time throwing on a missing production URL and clamping the
lens alongside the scoop. Close-out changed both after evidence: the existing `expo export` gate
runs production export without the secret URL, and the owner permitted "fail the build or boot
loudly", so absent URL → `null` extra → boot refusal while an insecure supplied URL still fails
the build. The lens's rounded corner arcs with 4dp side inset fit inside the bar's corner arcs at
full `segment − 8` width, so keeping the lens full width fixes edge labels overflowing a
33.5dp-clamped lens while the scoop clamp still protects the corner radius.

## Alternatives rejected

- Comparing tokens or timestamps to detect stale refreshes: misses same-token adoption and
  account switches; generation tickets cover all identity transitions in one mechanism.
- Blocking the shell on every consent transport failure: traps offline students on an
  unsatisfiable gate; pure fail-open fails the mid-session terms-update requirement.
- Per-screen Android back listeners: competing registrations and duplicated mapping; one pure
  route table with one subscription is testable.
- Keeping the 60dp lens width cap / 10dp widening: the owner's ruling rejects that deviation.
- Clamping the lens to the straight edge span at corner destinations: made the 81.5dp lens
  shrink to 33.5dp (and 16dp at 320dp) so labels overflowed the lens; geometric check shows the
  60dp-high, 22dp-radius lens inset 4dp sits inside the bar's 28dp corner arcs, so only the
  scoop path needs the corner clamp.
- Throwing at Expo config evaluation when production lacks the URL: breaks the existing
  `pnpm check` `expo export` gate that intentionally runs without secrets; runtime boot refusal
  satisfies "fail the build or boot loudly" without changing that gate.
- Keeping platform template permissions: blocked in `app.json`; release manifest proves only
  INTERNET plus the AndroidX self-defined permission.

## Consequences

- The shell fails closed on server-side consent errors, release misconfiguration and boot
  failures, and stays usable offline without trapping the student.
- Corner-destination lens/scoop geometry now differs in shape: the scoop is corner-clamped while
  the lens keeps segment−8 width; receipts justify this under the owner's "lens rendered as
  designed / corner clamp stays" ruling.
- Release builds require an HTTPS non-loopback API base URL supplied at build time; a missing URL
  boots to the truthful retry screen instead of sending credentials in cleartext.
- Debug APKs still carry the Expo/RN debug template `SYSTEM_ALERT_WINDOW`; release builds do not.
- The Gradle release-manifest task needs pnpm's `NODE_PATH` (`node_modules/.pnpm/node_modules`)
  when Gradle invokes Metro outside pnpm, because `babel-preset-expo` is a transitive package;
  debug APK builds do not bundle JS and are unaffected. Adding an explicit devDependency was left
  out of this hardening close-out to avoid a package/lock change.

## Evidence

- Commits on `fix/a1-hardening`: `79f7b7c` (implementation and tests), `8895cc7` (receipts and
  manifest), docs commit; full record `docs/verification/INCREMENT-A1-HARDENING.md` §2.
- Forced `TURBO_FORCE=true pnpm check`: 20/20 tasks, cached 0, **684 tests / 91 files**
  (mobile 171/34).
- Debug APK `51,957,568` bytes, SHA-256 `b4557441198c9fb6ee0d85067aba3207d93b6214df9f5a43e7f0e8e1fda08c6b`;
  release merged manifest `app/build/intermediates/merged_manifest/release/processReleaseMainManifest/AndroidManifest.xml`
  contains only `android.permission.INTERNET` and the AndroidX self-defined permission.
- 88 emulator receipts (21 screens × ar/en × light/dark + 4 narrow/font receipts) in
  `apps/mobile/receipts/` with manifest hashes.
- Graphify code-only rebuild at `8895cc7`: 4,555 nodes / 10,825 links / 239 communities.
