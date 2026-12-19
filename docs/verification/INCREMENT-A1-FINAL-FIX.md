# Increment A1 final fix — partner checkpoint, finding dispositions and close-out

**Date:** 2026-12-20 (Africa/Cairo)
**Assignment:** owner final A1 fix increment for the three high and seven medium findings from the
independent line-by-line review of PR #89, each of the fixed findings with a regression test that
can fail; one PR; fix only; staging untouched; synthetic data only; existing gates unchanged; no
direct commits to `main`; receipts recaptured only for surfaces that visibly change.
**Starting `main`:** `6b635191429f5a24e91cae68240021705add6bb8` (`fix(a1): harden app shell findings
and close out A1 hardening (#89)`), clean tree; staging tag `staging-2026.12.19.6` → `23a0d61`
untouched.
**Branch:** `fix/a1-final-fixes`

## 1. Partner checkpoint — recorded before any product code

### 1.1 Ground truth verified in this session

| Fact | Grade | Evidence |
|---|---|---|
| `main` = `6b63519`, clean tree; branch created from it | OBSERVED | `git switch -c fix/a1-final-fixes`, `git status --short --branch` |
| Staging untouched | OBSERVED | `bash scripts/verify-state.sh`: deployed tag `staging-2026.12.19.6` → `23a0d61`, health 200/200, `verify-state: PASS` |
| Mobile baseline 171 tests / 34 files | OBSERVED | `pnpm --filter @dr-pargal/mobile test` → 34 files, 171 tests |
| Worker runner currently double-counts compiled tests | OBSERVED | `services/worker/dist/` contains `email-transport.test.js`, `outbox.test.js`, `runtime.test.js`; `pnpm --filter @dr-pargal/worker exec vitest run` → **6 files / 24 tests**, while `... vitest run src` → **3 files / 12 tests**; `git ls-files` has **88** test files (worker 3, mobile 34) |
| Graphify graph exists and was queried before any edit | OBSERVED | `graphify-out/graph.json` at `built_at_commit 8895cc74…` (4,555 nodes / 10,825 links); `git diff --name-only 8895cc7..main` is docs-only, so source topology is current; five pre-change queries saved at `/root/.hermes/cache/scratch/dpa-a1-final/graph-queries.txt` (`AppRoot/splash/consent`, `createSessionManager/persist/signOut`, `OtpCode/native paste`, `SubscriptionScreen/history`, `assertReleaseBaseUrl/loopback`) — BFS depth 2, budget 400, **truncated** results quoted only as a locate aid; code evidence below is from direct file reads. Graphify used to locate symbols and confirm the affected modules before editing; `grep`/`read_file` used for the exact lines because AST graphs do not model string literals or React props. |

### 1.2 Finding-by-finding checkpoint

| # | Finding | Verdict | Code evidence at `6b63519` | Chosen fix | Regression test |
|---|---|---|---|---|---|
| H1 | Font-error boot screen unreachable: native splash never hidden on font error; tests mock the splash away | **CONFIRMED** | `apps/mobile/src/App.tsx:79` calls `preventAutoHideAsync` at module load; the boot effect returns at `:376` (`if (!fontsLoaded) return;`) before `hideSplash()` at `:377`, so `fontError` never reaches a hide call; `:893-901` renders `BootErrorScreen`, which is behind the still-visible native splash. `App.test.tsx:24-27` mocks `expo-splash-screen` with a no-op `hideAsync` and `:52-57` asserts only rendered text, never a hide call. | Hide the native splash whenever fonts settle — loaded **or** error — through one effect keyed on `[fontsLoaded, fontError]`; keep the existing services/boot-failure hides. `hideSplash` retains bounded retries. Alternative rejected: hiding only inside the boot-failure catch (still leaves the font-error path uncovered). | `App.test.tsx` uses a spied `hideAsync` and asserts it is called on (a) font error, (b) successful boot, (c) boot rejection. Before fix (a) fails. |
| H2 | Consent-error retry success dead-ends; initial-check errors strand the student on splash/sign-in; a session error leaves the overlay covering the route | **CONFIRMED** | `App.tsx:918-936` Retry calls `runConsentCheck(rt, "resume")`; `:280-291` `granted` in resume mode dispatches `consent_accepted` only when `navRef.current.route.name === "consent_gate"` (`:288`), so Retry from a boot-restore error (route `splash`, `initialNav`) clears `consentError` and falls to `SplashGateScreen` loading forever, and Retry after a sign-in error (route `signin`) leaves the sign-in screen over a live session; `:252-258` `SessionError` dispatches session routing but returns without clearing `consentError`, so `:918` keeps the overlay over the new route; `:323-334` restore runs `afterAuthenticated` in `initial` mode with no landing dispatch on error. | Clear `consentError` on every outcome. Add a pure `consentResolvedEvent(route, outcome)` landing table in `navigation.ts`: `granted` → `consent_accepted` on `consent_gate`, `signed_in` (no consent required) from pre-entry routes (`splash`, `welcome`, `signin`, `register`, `verify`, `forgot`, `device_*`, `session_expired`, `reconnect`), no navigation on `shell`/`course_detail`/`maintenance`/`essential_update`; `offline` uses the same pre-entry landing but never `consent_accepted`/`consent_required`; `required` keeps existing routing; `SessionError` clears the overlay and dispatches session-expired/reconnect. | `navigation.test.ts` table over every route × granted/offline; `App.test.tsx`: initial-check error → retry granted reaches Home; sign-in error → retry granted leaves sign-in for Home; retry SessionError shows session-expired and removes the consent overlay; initial error → retry offline clears the overlay into the shell. Each assertion fails before the fix (route stays splash/signin, or overlay stays). |
| H3 | Token resurrection through storage-write ordering: generation guards memory but not kv writes; late persist lands after sign-out/account switch | **CONFIRMED** | `session.ts:97-103` `persist`/`clearStored` call `kv.set`/`kv.remove` directly with no ordering; `:119-147` `adopt` awaits `persist` then re-checks the ticket (memory protected, write already landed); `:301-325` `signOut` bumps generation, awaits server logout, then `clearStored`; `:327-340` `updateStoredUser` persists before its ticket check. Interleaving: `kv.set` starts × `signOut` issues `kv.remove` which resolves × late `kv.set` resolves → key holds the old refresh token; next `restore()` at `:275` parses it and signs the previous account back in. | Serialize **all** session-store operations (`get`, `set`, `remove`) on one queue, and generation-check each write at execution time: `persist(stored, ticket)` enqueues a set that skips when `ticket !== generation`; `clearStored` enqueues a remove; `restore` reads through the queue. Identity transitions enqueue their store mutation so any in-flight write completes before the later remove/new-session write. `signOut` captures its ticket, clears memory immediately, queues the clear, awaits server logout, and only emits/returns signed-out state if its ticket is still current (a newer sign-in during logout is not clobbered). `expire` likewise guards before emitting. `adopt` adopts only when the queued persist reports the ticket still current. | `session.test.ts` deferred-store tests: (a) sign-in persist in flight while `signOut` runs → after release the store is empty and a fresh manager's `restore()` returns `signed_out` (before fix it returns `signed_in` as the old account); (b) account-switch persist in flight while a second `signIn` runs → final store and restore are the new account (before fix the late old write overwrites); (c) `updateStoredUser` persist in flight during sign-out → store stays cleared. |
| M1 | Consent check has no sequence or identity guard, so stale or cross-account results can apply | **CONFIRMED** | `App.tsx:245-317` `runConsentCheck` awaits `checkConsent` then applies the result with no request sequence and no snapshot of the session identity; `resumeCheck` (`:350-365`), the offline timer (`:301-308`), overlay Retry (`:924-928`), `afterAuthenticated` (`:319-321`), `submitSignIn` (`:495-496`) and `verifyCode` (`:547-548`) can overlap; `signOut` (`:657-670`) clears the timer but cannot cancel an in-flight check, so A's late result can apply after sign-out or after B signs in. | Add a monotonic `consentCheckSeqRef`; capture sequence and the session user id (`status === "signed_in"`/`"reconnect"` → `user.id`, else `null`) before awaiting; apply any outcome (including `SessionError`) only when `seq === consentCheckSeqRef.current`, the session is still `signed_in`, and the current user id equals the captured identity. Invalidate the sequence on sign-out and when a new check starts (new check increments anyway). Alternative rejected: comparing tokens only (misses same-token restore and sign-out/expiry). | `App.test.tsx` concurrency tests with a deferred requirements read: (a) two overlapping foreground rechecks, stale first result with `required` resolves after the newer `granted` → shell stays, no consent gate; (b) a check started as account A resolves after sign-out → welcome stays, no consent gate. Both fail before the guard. |
| M2 | Consent error to offline traps the overlay uncleared | **CONFIRMED** | `App.tsx:293-310` offline branch returns without `setConsentError(false)`; `:918` renders the consent error screen whenever `consentError` is true; Retry (`:926`) re-runs in resume mode, so an offline result leaves the overlay in place with no visible route behind it. | Covered by the H2 outcome clearing: every non-error outcome clears `consentError`; offline lands through `consentResolvedEvent` (pre-entry → shell; established gate/shell stay) and schedules the bounded retry. Retry screen remains for non-offline errors only. | `App.test.tsx`: initial consent error → Retry returns `offline` → consent error title gone, Home visible (`My courses`), before fix the overlay remains. |
| M3 | Native grouped code paste truncated by the input length cap before grammar parsing | **CONFIRMED** | `apps/mobile/src/ui/OtpCode.tsx:234` sets `maxLength={6}` on the hidden `TextInput`; native Android truncates an incoming paste/autofill to 6 characters before `onChangeText` (`:231`), so grouped `123 456` / `١٢٣ ٤٥٦` never reaches `parseOtpText` and becomes a partial/invalid string. The existing component test uses `fireEvent.change` (`OtpCode.test.tsx:58-72`), which bypasses the native cap, so it passed while the device path failed. | Remove `maxLength` from the TextInput; the JS grammar already bounds manual input (`classifyOtpInput` slices manual digits to 6 and routes anything else through `parseOtpText`). No new state or auto-submit change. Alternative rejected: raising to a larger cap (still truncates longer clipboard strings before the grammar can judge them). | `OtpCode.test.tsx`: assert the `otp-input` has no `maxLength` attribute (jsdom `maxLength === -1`), plus the grouped/Arabic grouped native-paste tests remain; before fix the attribute assertion fails. |
| M4 | A session request retry can re-execute one account's mutation as another | **CONFIRMED** | `session.ts:249-269` `request`: after `await fn(token)` throws `UNAUTHORIZED`, it calls `refreshNow()` and retries `fn(accessToken)` with no generation check; if the user signed out/switched to B meanwhile, `refreshNow` refreshes B's token and the retry executes A's `fn` under B's access token. The second `UNAUTHORIZED` path (`:262-265`) also calls `expire()` unconditionally, able to expire B. | Capture the generation ticket after `ensureAccess` and before calling `fn`; after the first `fn` rejects with `UNAUTHORIZED`, if the ticket is stale throw `SessionError("SESSION_EXPIRED")` without refreshing or retrying; after `refreshNow` returns `ok`, re-check the ticket before the retry; on a retry `UNAUTHORIZED`, expire only when the ticket is still current, else throw `SESSION_EXPIRED` leaving the newer session untouched. | `session.test.ts`: a request started as A blocks, A signs out and B signs in, then A's call rejects `UNAUTHORIZED` → request rejects `SESSION_EXPIRED`, `fn` is called exactly once (never with B's token), no refresh with B's token, B stays signed in with B's store; before fix `fn` is retried with the refreshed token. |
| M5 | Subscription history lacks the dedupe the report claimed | **CONFIRMED** | `SubscriptionScreen.tsx:80` appends `page.items` without dedupe; `:267` and `:274` render `[...state.data.history, ...historyExtra]`; the A1 hardening record `docs/verification/INCREMENT-A1-HARDENING.md:135` claimed rows deduped by id. The student contract `packages/contracts/src/entitlements.ts:114-129` exposes no `id` field (the safe projection has 11 fields), so the report's "by id" wording was itself inaccurate; `CoursesScreen.tsx:59-62` does dedupe by `course.id`. | Dedupe by a stable composite key over the full student-visible history projection (`kind`, `occurredAt`, `courseId`, `courseSlug`, plan ids, durations/amounts/expiry) when appending a page and when rendering; no contract/API change. Correct the record wording to composite content key, not id. | `SubscriptionScreen.test.tsx`: page 2 repeats a page-1 item plus one new item → after load-more each unique item renders once (grant row count 2, not 3); before fix duplicate renders. |
| M6 | Absolute test count double-counts compiled worker tests | **CONFIRMED** | `services/worker/package.json` test script is bare `vitest run` with no vitest config; after `pnpm build`, `services/worker/dist/*.test.js` (3 files, 12 tests) sit beside `src/*.test.ts` (3 files, 12 tests), and Vitest 5 runs both (OBSERVED: 6 files / 24 tests vs `vitest run src` 3/12). The forced record's "91 files" came from `find` including those untracked dist files while tracked source has **88** test files; the worker row 24/6 equals 12/3 source plus 12/3 dist. | Add `services/worker/vitest.config.ts` with `test.include: ["src/**/*.test.ts"]` (mirrors mobile's explicit include); correct STATE, SESSION-HANDOFF, CHANGELOG, verification record and ADR to the final forced counts, with the corrected baseline as 672 tests / 88 files (684/91 minus the 12 duplicated worker tests / 3 dist files). | `services/worker/src/vitest-config.test.ts` reads the worker config and asserts its include pattern covers `src/**/*.test.ts` and does not match a `dist/*.test.js` path; fails before the config exists. Plus observed runner output recorded in the close-out. |
| M7 | Loopback blocklist is exact-match only, so loopback variants pass the release URL guard | **CONFIRMED** | `apps/mobile/src/api/base-url.ts:13-18` and `:35-40` compare `hostname` against exactly `localhost`, `127.0.0.1`, `10.0.2.2`, `::1`, `[::1]`; `app.config.ts:7-13` mirrors the same exact list. Node `URL` probe: `https://127.0.0.2`, `https://0.0.0.0`, `https://localhost.`, `https://foo.localhost`, `https://[::]`, `https://[::ffff:127.0.0.1]` (hostname `[::ffff:7f00:1]`) all keep hostnames outside that list and pass `assertReleaseBaseUrl`. | Replace the exact match with an `isLoopbackHost` predicate in both places (kept mirrored because Expo's config loader does not follow the local TS import, as noted at `app.config.ts:18-22`): lowercase, brackets stripped; `localhost`, `*.localhost`, trailing-dot forms; IPv4 `127.0.0.0/8` and `0.0.0.0/8`; IPv6 `::`, `::1`, IPv4-mapped `::ffff:7f00:0/104` (both hex and dotted inputs normalize to hex via URL); keep emulator `10.0.2.2` exact. Release rejects all of them; dev allows http only for the same set. | `base-url.test.ts` release matrix adds `https://127.0.0.2`, `https://127.255.255.254`, `https://0.0.0.0`, `https://localhost.`, `https://api.localhost`, `https://[::]`, `https://[::ffff:127.0.0.1]`, and dev allows `http://127.0.0.2:18080`; `app-config.test.ts` production config rejects the same variants. Before fix each release case resolves instead of throwing. |
| M8 | Scoop interruption offset and velocity items — ride along only if cheap and proven | **DEFERRED (recorded for the glass-gate pass)** | `apps/mobile/src/design/scoop-motion.ts:91-95` `anchorOf` captures centre/lens/scoop but not `settleY`; `:110-112` computes a fresh settle from zero on interruption, so a ≤2dp vertical offset restarts; there is no frame timestamp/velocity state anywhere (`ScoopBar.tsx:240-249` only interpolates `t` from `Date.now() - started`). | Not changed in this increment: velocity continuity needs a frame-timing model and device motion proof; the settle offset is tiny and changes settled geometry. Recorded for the glass-gate pass as the assignment permits. | No code change; recorded here and in the close-out. |

### 1.3 Challenges explicitly raised by the owner

1. **Consent retry landing for every entry path.** The retry handler itself does not know how the
   overlay was entered; the landing decision therefore depends only on the current route and the
   authoritative outcome, not on a remembered mode. Route table:
   - `granted`: `consent_gate` → `consent_accepted`; pre-entry routes (`splash`, `welcome`,
     `signin`, `register`, `verify`, `forgot`, `device_limit`, `device_manage`, `device_list`,
     `session_expired`, `reconnect`) → `signed_in` with `consentRequired: false`; `shell`,
     `course_detail`, `maintenance`, `essential_update` → no navigation (reveals the route or
     keeps the blocking gate).
   - `offline`: pre-entry routes → `signed_in` with `consentRequired: false` (shell usable,
     bounded recheck scheduled); `consent_gate`/`shell`/`course_detail`/gate screens → no
     navigation; overlay always cleared.
   - `required`: `signed_in` on initial, `consent_required` on resume (existing behavior; works
     from every route).
   - `error`: overlay stays (truthful retry + sign out); remains for non-offline failures only.
   - `SessionError`: overlay cleared; `session_expired`/`reconnect` visible and navigable.
   First-run boot (`splash`) and sign-in (`signin`) paths therefore both land in the shell on a
   successful retry; no mode flag is needed, and a resume check from course detail does not lose
   the student's screen.
2. **Storage ordering that cannot resurrect a token under any interleaving.** The queue is the
   total order for all session-store reads/writes; every identity transition that bumps the
   generation either enqueues its store mutation (persist after adopt, remove on sign-out/expire)
   or does not write at all (stale ticket skip inside the queued operation). Therefore for any
   two operations, the later-enqueued one executes later; a late-resolving `kv.set` can only finish
   before a later `kv.remove`/`kv.set` that was enqueued behind it. Generation checks still run at
   execution time so a queued persist for an obsolete identity does not write at all when it
   reaches the head after a newer transition. `signOut` awaits its queued clear before reporting
   signed-out (only if its ticket is still current), so the promise resolving implies the store is
   already consistent for the new state. The deferred-store tests below force the exact old
   interleavings and assert the final stored value/restore result, not just memory state.
3. **M6 source truth.** The corrected baseline is `684 − 12 = 672` tests and `91 − 3 = 88` files
   (worker becomes `12 / 3` instead of `24 / 6`). The new regression tests added in this increment
   are reported separately in the final forced run; the record will publish the final absolute
   count with `git ls-files` source file inventory, not a `find` that includes build output.

### 1.4 Alternatives rejected

- H1: hiding the splash from the error screen component itself would scatter lifecycle calls into
  presentational screens and still miss the font-error-before-render window; one effect in
  `AppRoot` keyed on font settlement covers every boot outcome.
- H2: making Retry always run `mode="initial"` would land a resume error on Home, losing course
  detail/subscription context; route-aware landing preserves the current valid route and fixes
  the pre-entry dead ends. Forcing `consent_accepted` on every granted retry would be a no-op
  outside `consent_gate` (`navigation.ts:78-84`), so it cannot fix the splash/signin dead ends.
- H3: checking the generation immediately before `kv.set` alone still allows a transition to
  happen while the set promise is in flight; only serializing the store operations puts the
  clear/new write after the pending write.
- H4/M4: cancelling the in-flight request is not possible at the session boundary (the caller owns
  `fn`); rejecting the stale retry before refresh and before retry is the narrowest safe rule and
  leaves the newer account untouched.
- M5: adding an `id` to `EntitlementHistoryItem` would be an API/contract change, outside the
  scope fence and unnecessary in this increment; a content key over the safe projection is
  client-only.
- M6: excluding `dist` only in the root test command would leave a bare package run double-counting;
  a package-local vitest config fixes the actual runner.
- M7: blocklisting a handful of literal strings would keep chasing forms; a numeric/prefix
  predicate covers the whole loopback range and IPv6-mapped forms in one rule.

### 1.5 Plan — small checkable steps (state saved after each)

1. Checkpoint commit (this file).
2. H1 splash hide on every boot outcome + spy test (RED→GREEN).
3. H2/M1/M2 consent outcome clearing, route-aware landing table, sequence/identity guard +
   navigation/App tests (RED→GREEN).
4. H3 session store queue + generation-checked writes + deferred-store tests (RED→GREEN).
5. M4 request retry generation guard + cross-account request test (RED→GREEN).
6. M3 OTP maxLength removal + no-cap test; M5 history composite dedupe + duplicate-page test;
   M7 robust loopback predicate in base-url/app.config + matrices; M6 worker vitest config +
   guard test.
7. Docs: ADR-0037, spec 0014 amendment, verification close-out, STATE, SESSION-HANDOFF,
   CHANGELOG, ADR index.
8. Forced full `pnpm check` (with `DPA_TEST_ADMIN_URL` as recorded), graphify code-only rebuild,
   count reconciliation, PR with verify/security/analyze/CodeQL green; record evidence and
   not-verified items.

### 1.6 Scope fence

Fix only: the three high and seven medium findings above, their regression tests and the record
correction. No new screen, feature, player, playback, payment, downloads, push, small-update
mechanism, backend change or release build. Staging untouched; synthetic data only; existing gates
unchanged; no direct commits to `main`. Receipts only if a surface visibly changes (none of the
planned fixes changes rendered layout/copy; the OTP input is visually identical and has no receipt
screen; the consent screens keep their existing visuals — confirm at close-out and recapture only
if a receipt diff proves otherwise).

## 2. Close-out — verification, corrections and evidence (2026-12-20)

### 2.1 Commits and scope

| Item | Evidence |
|---|---|
| Branch | `fix/a1-final-fixes` from `6b63519`; checkpoint `1cacbf6`; implementation commits `f3e04ce` (H1), `fe8c087` (H2/M1/M2), `23a22e3` (H3), `7b5b72a` (M4), `7d9feb6` (M3), `30705cf` (M5), `40d23cf` (M7), `6565ba5` (M6); docs close-out commit on this branch |
| PR | PR #90 to `main`; `verify`, `security`, `analyze`, `CodeQL` required green on the final head; owner assignment 2026-12-20 authorizes this close-out; protected docs paths (`docs/adr/0037-a1-final-fix.md`, `docs/adr/README.md`, `docs/specs/0014-student-app-shell.md`, `docs/STATE.md`, `docs/SESSION-HANDOFF.md`) updated under that assignment |
| Scope fence | Fix only for the three high and seven medium findings; no new screen, feature, player, playback, payment, downloads, push, small-update mechanism, backend, contract, schema, migration or release build; staging untouched; synthetic data only; existing gates unchanged; no direct commits to `main` |
| Receipts | None recaptured: no rendered layout or copy changed (H1 native splash, H2/M1/M2 consent state/landing, H3/M4 session layer, M3 hidden input prop, M5 duplicate collapse, M6 test runner, M7 URL guard); 88 existing receipt files and `manifest.json` unchanged |

### 2.2 Finding-by-finding final report

| # | Final state | Fix (source) | Regression evidence (RED before → GREEN after) |
|---|---|---|---|
| H1 | **FIXED** | `App.tsx` effect hides the native splash when `fontsLoaded \|\| fontError !== null`; existing services/boot-failure hides kept | `App.test.tsx`: `expo-splash-screen` `hideAsync` is now a spy; font-error, boot-rejection and successful-boot tests assert it is called. RED: `a font load error … hides the native splash` failed (hideAsync never called, waited to timeout). GREEN: 10 App tests pass. |
| H2 | **FIXED** | `navigation.ts` `consentResolvedEvent(route, outcome)` route-aware landing table; `App.tsx` clears `consentError` on every outcome including `SessionError`/`offline`, uses the table for granted/offline, keeps `required` routing, ignores `required` over blocking gates | `navigation.test.ts` table over all routes × granted/offline; `App.test.tsx` four tests: initial-error retry granted → Home; sign-in-error retry granted leaves sign-in → Home; retry `SessionError` clears overlay → `Session ended`; retry offline clears overlay → Home. RED: all four failed (`My courses` / `Session ended` absent; overlay or splash/signin remained). GREEN: pass. |
| H3 | **FIXED** | `session.ts` single promise queue for all session-store `get`/`set`/`remove`; `persist(stored, ticket)` checks generation before and after write; `adopt`/`updateStoredUser` use it; `signOut` clears memory and queues clear before logout, emits only on current ticket; `expire` ticket-guarded; `restore` reads through the queue | `session.test.ts` deferred-store tests: (a) sign-in persist in flight during sign-out → store empty, fresh `restore()` `signed_out`; (b) previous-account persist in flight while B signs in → store/restore B. RED: (a) store key still present after clear; (b) stored `refresh-a` overwrote B. GREEN: all 16 session tests pass. |
| M1 | **FIXED** | `App.tsx` `consentCheckSeqRef` + captured session user id; results (and session-error routing) apply only when sequence current and identity still matches signed-in user; sign-out/accept invalidate; expired state accepted for the check's own session error | `App.test.tsx` concurrency tests via foreground `AppState` changes: stale older check resolving `required` after newer grant cannot gate; check resolving after sign-out cannot gate. RED: `Updated terms` gate appeared in both. GREEN: shell/Welcome stay. |
| M2 | **FIXED** | `App.tsx` offline branch clears `consentError`, lands via `consentResolvedEvent` (pre-entry → shell; gate/shell stay) and keeps bounded recheck timer | `App.test.tsx` initial error → retry offline clears overlay and shows Home; RED overlay remained. GREEN pass. |
| M3 | **FIXED** | `OtpCode.tsx` removes native `maxLength={6}`; `classifyOtpInput`/`parseOtpText` bound manual input and parse grouped/Arabic pastes | `OtpCode.test.tsx` asserts hidden input `maxLength === -1`; RED observed `expected 6 to be -1`; GREEN 13 tests (grouped/Arabic/partial/manual all pass). |
| M4 | **FIXED** | `session.ts` `request()` captures generation after `ensureAccess`; stale `401` throws `SESSION_EXPIRED` before refresh/retry; after refresh re-checks; retry `401` expires only on current ticket | `session.test.ts` request blocked as A, A signs out, B signs in, A's call rejects `UNAUTHORIZED`; RED resolved `access-b2` (retried as B); GREEN rejects `SESSION_EXPIRED`, `fn` called once, no refresh, B store intact. |
| M5 | **FIXED** | `SubscriptionScreen.tsx` composite `historyItemKey` over the 11-field safe projection; dedupes on append and render; record wording corrected (contract has no id) | `SubscriptionScreen.test.tsx` repeated page item plus one new item; RED rendered 3 grants; GREEN renders 2 with load-more gone. |
| M6 | **FIXED** | `services/worker/vitest.config.ts` includes only `src/**/*.test.ts`; guard test pins it; docs/record counts corrected | RED: bare worker run was 6 files / 24 tests versus `vitest run src` 3/12; guard test failed `ENOENT` before config. GREEN: worker bare run 4 files / 13 tests; full forced run 686/89; source `git ls-files` test files = 89. |
| M7 | **FIXED** | `base-url.ts` `isLoopbackHost`/`isUnspecifiedHost` (localhost variants, 127/8, 0/8, ::, ::1, IPv4-mapped, emulator 10.0.2.2); mirrored in `app.config.ts`; release rejects both sets; dev http only loopback/emulator | `base-url.test.ts` and `app.config.test.ts` variant matrices; RED: `127.0.0.2` did not throw in release/config and dev http threw; GREEN: 8 base-url/app-config tests pass. |
| M8 | **DEFERRED (recorded)** | Not changed: `anchorOf` omits `settleY` and there is no frame-time velocity model; recorded for glass-gate pass per assignment | No code change; recorded in checkpoint §1.2, ADR-0037 and this close-out. |

#### Corrections to the record and checkpoint

- **Test count source truth (M6).** PR #89's record claimed **684 tests / 91 files** with “91 test
  files verified against source”. The 91 was a `find` that included three untracked compiled files
  (`services/worker/dist/email-transport.test.js`, `outbox.test.js`, `runtime.test.js`); the worker
  row 24/6 was 12/3 source tests plus 12/3 compiled copies. Source baseline is **672 tests / 88
  files**; this increment adds 13 mobile tests (no new mobile file) and 1 worker guard test/file →
  **686 tests / 89 files** (verified by `git ls-files`: 89 test files; per-package counts below).
- **History dedupe wording (M5).** The A1 hardening record's H4 row said rows were “deduped by id”;
  `EntitlementHistoryItem` has no `id` field (`packages/contracts/src/entitlements.ts:114-129`).
  The implemented key is the full student-visible composite projection; the record is corrected
  here and in ADR-0037.
- **Checkpoint prediction check.** The checkpoint proposed 686/89 after the planned tests and
  M8 deferral; the forced run confirms exactly 686 tests / 89 files.

### 2.3 Test count reconciliation and gates

- **Forced run (code head before docs close-out):**
  `TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check` exit 0,
  **20/20 tasks, cached 0, 686 tests / 89 files**; log
  `/root/.hermes/cache/scratch/dpa-a1-final/check-1.log`.
- **Per package:** mobile **184/34**; api 234/22; db 43/3; email 34/4; core 32/5; contracts 47/1;
  contracts-gen 22/2; worker **13/4**; config 12/1; design-tokens 15/3; admin 29/6; i18n 14/1;
  guards 7/3. Sum = **686 tests / 89 files**. Source test files via `git ls-files` =
  **89**; no filtered, skipped or counted-externally tests in the run (all `passed`).
- Contract unchanged (no API/contract edits); typecheck, lint, naming, docs-check, staging and
  backup/monitor guards, boundaries, build/export all green as part of the 20 tasks.
- **Final docs-inclusive forced run** after the close-out commit: recorded in the PR and
  `/root/.hermes/cache/scratch/dpa-a1-final/check-2.log` (same 686/89, 20/20, cached 0).

### 2.4 Graphify and docs

- **Graphify pre-change:** five queries saved at
  `/root/.hermes/cache/scratch/dpa-a1-final/graph-queries.txt` (truncated BFS locate aid; direct
  source reads supplied every line evidence).
- **Graphify rebuild:** code-only `graphify extract . --code-only` + `graphify cluster-only .
  --no-label` at `6565ba5` → **4,578 nodes / 10,881 links / 240 communities**; log
  `/root/.hermes/cache/scratch/dpa-a1-final/graphify-extract.log`. **402/402** tracked code files
  in modeled extensions appear in the graph; 12 tracked CSS files remain the extractor blind spot;
  three no-symbol warnings named (`base-url.test.ts`, worker `vitest-config.test.ts`,
  `vitest.config.ts` — file nodes present, no symbols). `graphify-out/` is gitignored.
- **Docs:** ADR-0037 added and indexed in `docs/adr/README.md`; spec 0014 amended (status, A1-05,
  A1-06, A1-10, S3, S4, acceptance 2); this verification record §2; `docs/STATE.md`,
  `docs/SESSION-HANDOFF.md`, `CHANGELOG.md` updated.

### 2.5 What was verified and what was not

| Verified | How |
|---|---|
| All H1–H3, M1–M7 fixes with regression tests that failed before and pass after | focused RED runs recorded above; mobile 184/34, worker 13/4; forced `pnpm check` 20/20 cached 0, 686/89 |
| Consent landing table covers every `NavRoute` × granted/offline; App overlay clears on granted/offline/session-error; stale sequence and post-sign-out results discarded | `navigation.test.ts`, `App.test.tsx` (10 tests) |
| Session store ordering under deferred writes (sign-out and account switch); cross-account request retry rejected without refresh/retry | `session.test.ts` (16 tests) |
| Native OTP input has no length cap; grouped/Arabic/partial/manual paths unchanged | `OtpCode.test.tsx` (13 tests) |
| Subscription history duplicate across pages renders once; pagination terminal behavior unchanged | `SubscriptionScreen.test.tsx` (2 tests) |
| Release/dev URL guard covers loopback/unspecified/mapped variants in runtime and Expo config | `base-url.test.ts` + app-config test (8 tests) |
| Worker bare test run executes source only (4/13) and full workspace count reconciles to 89 source files | `pnpm --filter @dr-pargal/worker test`; `git ls-files`; forced run logs |
| Staging untouched | `bash scripts/verify-state.sh` still reports tag `staging-2026.12.19.6` → `23a0d61`, health 200/200, `verify-state: PASS`; no staging request made |
| Receipts unchanged | no rendered surface/layout/copy changed; no receipt file or manifest diff; no recapture needed |

| Not verified (stated plainly) | Why / next |
|---|---|
| Physical-device font-error splash hide (native splash lifecycle on a real Android build) | No physical device attached; proven by an `AppRoot` effect + spy test that fails before the fix; emulator/device observation remains an external gate |
| Real Android clipboard/autofill grouped paste with `maxLength` removed | Component test proves the prop is gone and grammar paths pass in jsdom; actual Android IME/paste behavior was not re-observed on an emulator or device in this increment |
| Long-running foreground consent retry timer over hours on device | Unit/App tests with fake/explicit state only |
| Release APK build/signing and release boot refusal on a release binary | No release APK built/signed; release key gate unchanged; unit tests pin the URL/config behavior |
| Scoop interruption settle-offset/velocity continuity | Deferred to glass-gate pass (`M8`), recorded for that pass |

