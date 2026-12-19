# ADR-0037: A1 final fix — boot splash, consent landing and staleness, session store ordering, request retry, OTP cap, history dedupe, test runner and loopback guard

**Status:** Accepted — owner assignment 2026-12-20 (A1 final fix increment, PR #90)
**Date:** 2026-12-20
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

The independent line-by-line review of PR #89 found three high and seven medium defects in the
A1 shell before its first internal release:

- H1: a font error renders `BootErrorScreen` behind a native splash that is never hidden, and
  the test mocked `hideAsync` without asserting it.
- H2: consent-error retry success dead-ends — Retry rechecks in resume mode while `granted`
  only dispatched from `consent_gate`, initial-check errors left the route on `splash` or
  `signin` behind a live session, and a `SessionError` left the overlay covering the session
  route. M2: an offline retry left the error overlay uncleared.
- H3: the generation ticket guarded memory but not the key-value store: a persist already in
  flight could land after a sign-out clear or account-switch write and resurrect a refresh
  token for the next `restore()`.
- M1: consent checks had no sequence or session-identity guard; stale or cross-account results
  could apply.
- M3: the hidden OTP `TextInput` capped input at `maxLength={6}`, so native grouped paste was
  truncated before the strict grammar saw it.
- M4: a session `request` retry after `401` could refresh and re-execute one account's
  mutation with another account's token after a sign-out/switch.
- M5: Subscription history appended pages without dedupe although the record claimed rows were
  deduped by id; the student contract exposes no id field.
- M6: the absolute test count double-counted compiled worker tests (`services/worker/dist`
  copies) — observed 6 files / 24 tests versus 3 source files / 12 tests.
- M7: the release base-URL guard matched only literal `localhost`, `127.0.0.1`, `10.0.2.2`,
  `::1`, so `127.0.0.2`, `0.0.0.0`, `localhost.`, `*.localhost`, `[::]` and IPv4-mapped loopback
  passed.
- M8: scoop interruption settle-offset continuity and velocity continuity were noted as optional
  ride-alongs only if cheap and proven.

## Decision

1. **Boot splash (H1):** one effect in `AppRoot` hides the native splash as soon as fonts settle
   — `fontsLoaded || fontError !== null` — in addition to the existing services/boot-failure
   hides; the boot-failure screen can never sit behind the native splash. Tests spy `hideAsync`
   and assert it on font error, boot rejection and successful boot.
2. **Consent landing (H2/M2):** a pure `consentResolvedEvent(route, outcome)` table decides
   landing from the current route for `granted` and `offline`: `consent_gate` → `consent_accepted`
   only on granted; pre-entry routes (`splash`, `welcome`, `signin`, `register`, `verify`,
   `forgot`, device surfaces, `session_expired`, `reconnect`) → `signed_in` without consent
   requirement; `shell`, `course_detail`, `maintenance`, `essential_update` stay. Every outcome
   (including `offline` and `SessionError`) clears `consentError`, so no overlay traps the route;
   `SessionError` clears and dispatches session-expired/reconnect; non-offline errors stay on the
   truthful retry/sign-out screen; `required` keeps initial `signed_in(consentRequired)` and
   resume `consent_required` (ignored over maintenance/essential update).
3. **Consent sequence and identity (M1):** each `runConsentCheck` takes a monotonically
   increasing sequence and records the session user id before awaiting. Normal results apply
   only when the sequence is still current and the session is still `signed_in` for the same user
   id; a propagated session error applies only for the same identity (sign-out is rejected;
   expired state is accepted because the check's own session error can produce it). Sign-out,
   acceptance and unmount/sequence replacement invalidate older checks; two overlapping
   foreground checks keep only the latest.
4. **Session store ordering (H3):** all session-store `get`/`set`/`remove` operations run on one
   promise queue, and every write is generation-checked at execution time and after the write.
   `adopt`/`updateStoredUser` persist through the queue; `signOut` clears memory and enqueues
   its clear before the server logout, emitting `signed_out` only when its ticket is still
   current; `expire` guards its emit the same way; `restore` reads through the queue. A late
   write therefore always precedes a later clear/new-session write, and an obsolete queued
   write skips instead of landing.
5. **Request retry identity (M4):** `request()` captures the generation after `ensureAccess`;
   a `401` retry is rejected with `SESSION_EXPIRED` if the ticket is stale at the error, after
   the refresh, or at the retry `401`, so no refresh/retry/expire can act on a newer identity.
6. **Native OTP paste (M3):** remove `maxLength` from the hidden input; the JS grammar bounds
   manual input (`classifyOtpInput` slices manual digits and routes anything else through
   `parseOtpText`), so grouped and Arabic grouped pastes reach the parser intact.
7. **History dedupe (M5):** dedupe Subscription history by a composite key over the full
   student-visible projection (the contract has no id) both when appending a page and when
   rendering; the record wording is corrected from “by id” to composite content key.
8. **Worker test runner (M6):** add `services/worker/vitest.config.ts` with
   `test.include: ["src/**/*.test.ts"]`, keeping compiled `dist/*.test.js` out of the count; add
   a guard test that pins the config. Correct the source-truth baseline to **672 tests / 88
   files** (684/91 minus the duplicated 12 worker tests / 3 compiled files) and publish the final
   forced count (**686 tests / 89 files** after this increment's 13 mobile tests and 1 worker
   guard test).
9. **Release URL guard (M7):** a numeric/prefix `isLoopbackHost` (case-insensitive, bracketed
   IPv6, `localhost`/trailing dot/`*.localhost`, IPv4 127/8, IPv6 ::1 and IPv4-mapped 127/8,
   emulator 10.0.2.2) plus `isUnspecifiedHost` (IPv4 0/8, IPv6 :: and mapped 0/8) in
   `base-url.ts` and mirrored in `app.config.ts`; release rejects loopback, unspecified and
   emulator hosts; dev allows http only for the loopback/emulator set.
10. **Scoop motion (M8):** interruption settle-offset continuity and velocity continuity are
    deferred to the glass-gate pass (no frame-timestamp/velocity model; the ≤2dp settle restart
    affects settled geometry and needs device motion proof).

## Alternatives rejected

- Hiding the splash inside `BootErrorScreen` would scatter lifecycle calls into a presentational
  screen and still miss the window before render; one `AppRoot` effect keyed on font settlement
  covers every outcome.
- Making consent Retry always run `mode="initial"` would reset a resume error on course detail or
  subscription to Home; route-aware landing preserves the valid route and fixes `splash`/`signin`.
- Checking the generation before `kv.set` without serializing would still allow a transition
  during the in-flight write; only queue ordering places the later clear/new write after it.
- Comparing tokens instead of generation tickets misses same-token restore and account switches;
  cancelling the in-flight request is impossible at the session boundary because the caller owns
  `fn`; rejecting a stale retry before refresh/retry is the narrowest safe rule.
- Adding an `id` to `EntitlementHistoryItem` would be an API/contract change outside the scope
  fence; a client-side composite key over the safe projection is available now.
- Filtering `dist` only in the root test command would leave a bare package run double-counting;
  the package-local Vitest config fixes the runner itself.
- Blocklisting a few literal host strings keeps chasing forms; the range/prefix predicate covers
  the loopback and IPv4-mapped families in one rule.

## Consequences

- Every consent outcome is truthful and navigable from boot, sign-in, resume or an error overlay;
  stale/cross-account results cannot apply and an offline retry clears the overlay to the shell or
  valid route.
- The session store is linearized with memory generation guards: sign-out and account switch
  cannot be resurrected by a late persist, and a stale request retry cannot mutate under the new
  account.
- Native grouped OTP paste reaches the strict grammar on Android; the hidden input remains
  visually identical.
- Worker tests are counted once from source; future package runs stay source-only.
- Release builds reject the loopback/unspecified host family at build and boot; dev http is
  restricted to loopback/emulator hosts.
- No rendered screen/layout/copy changed, so no receipt recapture was required; staging is
  untouched and there is no backend/contract/migration change.
- Follow-up for the glass-gate pass: scoop interruption settle offset and velocity continuity
  (recorded, not implemented).

## Evidence

- Partner checkpoint and close-out: `docs/verification/INCREMENT-A1-FINAL-FIX.md` §1–§2.
- Branch `fix/a1-final-fixes` from `6b63519`: checkpoint `1cacbf6`; implementation commits
  `f3e04ce` (H1), `fe8c087` (H2/M1/M2), `23a22e3` (H3), `7b5b72a` (M4), `7d9feb6` (M3),
  `30705cf` (M5), `40d23cf` (M7), `6565ba5` (M6); docs close-out commit.
- Forced `TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check`:
  20/20 tasks, cached 0, **686 tests / 89 files** (mobile 184/34, worker 13/4, api 234/22, db
  43/3, email 34/4, core 32/5, contracts 47/1, contracts-gen 22/2, config 12/1, design-tokens
  15/3, admin 29/6, i18n 14/1, guards 7/3).
- Graphify code-only rebuild at `6565ba5`: 4,578 nodes / 10,881 links / 240 communities; 402/402
  tracked modeled code files covered (CSS remains an extractor blind spot).
