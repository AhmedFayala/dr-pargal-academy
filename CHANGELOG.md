# Changelog

All notable changes to this repository are recorded here. The format follows Keep a Changelog; versions follow SemVer once application releases begin.

## [Unreleased]

### Fixed / Changed — Layer 3 review repair, atomic trial seed, and release 3 preparation (2026-12-20)

- **Auth frame and centring:** `AuthLayout` renders from a pure `authFrame` with a measured top row (48dp fallback), `paddingTop = max(topReserve, footerArea)` and `paddingBottom = max(0, topReserve − footerArea)` so the block centre is the screen centre for every settled footer height (clamp shift removed); the keyboard-open frame drops the phantom bottom reserve (`paddingBottom = 0`), keeping a fitting form centred and non-scrollable.
- **Direction guard:** the auth shell root forces `direction: ui.dir`; AuthLayout and App tests assert `direction:rtl` / `direction:ltr` per locale alongside the logical-start resolver.
- **Keyboard behaviour:** the measured IME lift is animated over 180 ms with `Animated.timing` (LayoutAnimation refuted on Fabric Android), adds the Android system-bar inset the RN keyboard event subtracts (`authKeyboardLift`), and reveals the focused input via `scrollResponderScrollNativeHandleToKeyboard` + `TextInput.State.currentlyFocusedInput` on keyboard show and on focus while open; `adjustResize` was proved ineffective on this edge-to-edge build.
- **Top-row shrink chain and layout proof:** `BrandLockup`/`BrandWordmark` constrain (`minWidth:0`, `flexShrink:1`, `maxWidth:100%`); 320/359/360/393dp font-1.3 geometry for ar+en is committed under `receipts/top-row/`.
- **Font-retry busy state:** `retryFonts` is single-flight via a ref, `Button` exposes `aria-busy={loading}`, and a deferred reload test asserts busy/disabled state and no second reload.
- **Trial seed:** `infra/scripts/seed-staging-trial.py seed|remove` now run as one transaction each with a `[SYNTHETIC TRIAL]` marker guard, marker-aware `ON CONFLICT … DO UPDATE … WHERE`, grants/revocations inside the transaction and pre-COMMIT assertions; proven on staging (negative guard exit 1 no writes; seed ×2 counts 2/5/2/2/2, ledger events 27→27; live login 200, 3 courses, 2 entitlements; probe sessions 0/0).
- **Record correction:** Layer 2's premature merge/green claims and the HANDOFF keyboard-checkpoint retrofit are corrected in `docs/verification/INCREMENT-AUTH-COMPOSITION.md` §3 and the HANDOFF row.
- **Receipts / tests / version:** 98 shots kept, 56 recaptured (44 matrix + 12 extras), proofs `auth-proof/` 5, `top-row/` 5, `keyboard-lift/` 4; manifest/README reconciled; mobile 257 tests / 45 files; forced `pnpm check` 20/20 cached 0 — **766 tests / 102 files** (+8/+0 vs 758/102); debug APK 162,942,636 B sha256 `f3d880f9…`; `apps/mobile/app.json` advanced to **1.0.2 / versionCode 3**; ADR-0042.
- **Release 3 (live):** code PR #105 merged as `3401a0de3226034b3679b58399e24a2ce45d1009`; internal release 3 is `1.0.2` / versionCode 3, arm64-v8a, 25,932,592 B, SHA-256 `d592c262805b3627d89935fd2fecce7426cfc67ab8831a48da7e2d322aabfdbe`, Phase-0 signed (`b042…89:01`), identical on server `/srv/drpargal/releases/`, GitHub prerelease `v1.0.2-internal.3` and the site download; staging `app_releases` row `01a29252-6f7c-76ee-9ac2-8d20fd6ef2f8` (min 1, essential false); live gate v1/v2 `updateAvailable:true`, v3 `false`; install-over and release embedded cold start verified on the emulator. Written state for the next layer: large in-app update flow.

### Fixed — Layer 2 auth-screen composition (2026-12-20, PR #104)

- **Layer 1 medium 1 — unsupported platform language:** only empty/whitespace and `und*` tags fall through to Intl; a present real platform language maps directly (`ar*`→ar, `en*`→en, any other→ar) without consulting Intl, and the same rule applies to the Intl fallback after an absent tag.
- **Layer 1 medium 2 — window-background test:** reads `src/design/fixtures/styles.xml` through `@expo/config-plugins`, executes `plugins/with-window-background.js` through its `.mods.android.styles` action, asserts `AppTheme.android:windowBackground = @color/splashscreen_background`, existing item preservation, single carrier, and stale-value replacement; mutation (`add: false` + wrong parent) fails 2 tests.
- **Layer 1 medium 3 — font-error Retry:** `App` uses explicit `loadAsync(APP_FONTS)` keyed by `fontAttempt`; font error renders `BootErrorScreen` at the app boundary with busy Retry; Retry reloads fonts and reaches Welcome on recovery; repeated failure stays truthful.
- **Auth family composition:** one `AuthLayout` shell for sign-in, create-account, and reset-password with Welcome — integrated 48dp back in the top row (no lone arrow row), compact top row below 360dp (icon-only language control, 4dp gaps), centred moderate `h2` block (6dp subtitle gap, 24dp section / 12dp form rhythm), pinned quiet switch footer measured out of the ScrollView viewport, keyboard-height lift with footer hidden under the IME, opaque header band, scroll indicator/scroll only on measured overflow (1px tolerance), truthful disabled primaries while required fields are empty, checkbox 8dp beside agreement text, raw terms version removed from Register and raw version/hash removed from ConsentGate, consistent logical-start Arabic placeholders/text (auth-family scope), `forgot.remembered`/`forgot.signIn` i18n keys, done-step cleanup.
- **Tests / receipts / docs:** mobile 249 tests / 45 files; forced `TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check` exit 0, 20/20, cached 0 — **758 tests / 102 files** (+21/+3 vs 737/99); guards 11/11; 98 receipts (84 matrix + 14 extras), 40 matrix shots recaptured (welcome + 9 AuthLayout surfaces), 8 320dp/font-1.3 extras (register/forgot-request new), `auth-proof/` keyboard-open + scrolled 320 + geometry.json; debug APK 162,942,636 B sha256 `e381cc38…`; ADR-0041; `docs/verification/INCREMENT-AUTH-COMPOSITION.md` §1–§2; staging untouched; release APK/device verification deferred to Layer 3.

### Fixed — Layer 1 launch and preferences (2026-12-20, PR #103)

- **Launch wordmark (defect 1):** `App` now waits for stored prefs and font settlement before mounting `AppRoot`, so the two-line wordmark is measured with bundled fonts; the launch wrapper is full width, starts from the completed arch, animates only the wordmark rise/fade (120 ms delay + 240 ms; settled 360 ms; reduced motion static), and holds the full brand name in ar/en × light/dark (no clip/ellipsis).
- **Stored preferences before the first frame (defect 2):** boot gate reads `loadPrefs` before any branded React frame; system theme and phone language remain first-launch defaults; manual choices initialize `AppRoot` and are never overridden; legacy v1→v2 migration returns the parsed choice even when v2 write/remove fails and deletes v1 only after a successful write.
- **Native-splash handoff and status bar (defect 3):** launch arch is anchored on native-splash geometry (112 dp SVG box, `archVisualOffset: 1.75`, visual centre at window centre; native 140 dp splash image content matches), native splash hides after the first React frame + two rAF, launch content fades out over the opaque launch background and unmounts before Welcome (no ghost overlap), `expo-status-bar` drives icon colour from resolved mode, and `with-window-background.js` sets Android `windowBackground` to the day/night `@color/splashscreen_background`.
- **Language fallback and preference failure safety (defect 4):** empty/whitespace and `und*` device tags are treated as absent and fall through Intl before the documented Arabic-first default; preference migration preserves legacy choices on storage failures.
- **Pixel-sampled asset tests (defect 5):** Node `zlib` PNG decoder + assertions on actual icon/adaptive/monochrome/splash pixels, accent-vs-background contrast, byte-identical light/dark splash alpha masks, and splash-versus-launch geometry; temporary cream-on-cream mutation failed 4 tests (assets restored).
- **Tests / receipts / docs:** mobile 228 tests / 42 files; forced `TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check` exit 0, 20/20, cached 0 — **737 tests / 99 files** (+12/+0 vs 725/99); launch receipts recaptured (ar/en × light/dark), `launch-handoff/` with `handoff.json`, five `launch-motion/` frames, manifest/README updated; debug APK 162,942,640 B sha256 `9f4e395d…`; ADR-0040; `docs/verification/INCREMENT-LAUNCH-PREFERENCES.md` §1–§3; staging untouched; release APK/device verification deferred to Layer 3.

### Fixed — A1 final fix increment (2026-12-20, PR #90)

- **Boot splash on font error (H1):** the native splash now hides when fonts settle — loaded or failed — in one `AppRoot` effect, so `BootErrorScreen` is reachable on a real device; tests spy `hideAsync` and assert it on font error, boot rejection and successful boot.
- **Consent landing and overlay (H2/M2):** pure `consentResolvedEvent` route table lands `granted`/`offline` from every pre-entry route into the shell, continues the consent gate only on a grant, and stays on shell/course/gate routes; every consent outcome (including offline and `SessionError`) clears the error overlay; `SessionError` routes to session-expired/reconnect behind a cleared overlay.
- **Consent sequence/identity guard (M1):** each check takes a sequence and the starting user id; stale, cross-account or post-sign-out results cannot apply; sign-out and acceptance invalidate in-flight checks.
- **Session store ordering (H3):** all session-store reads/writes run on one queue with generation checks before/after write; sign-out clearing memory and queueing its clear before server logout, ticket-guarded `expire`/`restore`/`updateStoredUser`; a late persist can no longer resurrect or overwrite the stored session after sign-out or account switch (deferred-store tests).
- **Request retry identity (M4):** `session.request` captures the generation after `ensureAccess`; after an account switch or sign-out a `401` retry throws `SESSION_EXPIRED` without refreshing, retrying under the new account, or expiring the newer session.
- **Native OTP paste (M3):** removed native `maxLength={6}` from the hidden input so grouped/Arabic grouped pastes reach the strict grammar intact; manual typing remains bounded in JS.
- **Subscription history dedupe (M5):** repeated entries across pages dedupe by the full student-visible composite projection (contract exposes no id); record wording corrected from “by id”.
- **Worker test count (M6):** `services/worker/vitest.config.ts` restricts tests to `src/**/*.test.ts`; guard test added. Corrected source baseline: **672 tests / 88 files** (PR #89's 684/91 counted 3 compiled `dist` worker test files / 12 tests twice).
- **Loopback base-URL guard (M7):** `isLoopbackHost`/`isUnspecifiedHost` cover localhost variants, 127/8, 0/8, `::`, `::1`, IPv4-mapped loopback and 10.0.2.2 in runtime and Expo config; release rejects them.
- **Scoop motion follow-up (M8):** interruption settle-offset and velocity continuity recorded for the glass-gate pass (not changed).
- **Tests / gates / artifacts:** forced `TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check` 20/20, cached 0 — **686 tests / 89 files** (mobile 184/34; worker 13/4; api 234/22; db 43/3; email 34/4; core 32/5; contracts 47/1; contracts-gen 22/2; config 12/1; design-tokens 15/3; admin 29/6; i18n 14/1; guards 7/3); contract unchanged; no rendered surface changed so no receipts recaptured (88 remain); graphify code-only rebuild 4,578 nodes / 10,881 links / 240 communities at `6565ba5` (402/402 modeled code files; CSS blind spot unchanged); ADR-0037, spec 0014 amended, `docs/verification/INCREMENT-A1-FINAL-FIX.md` §1–§2; staging untouched.

### Fixed — A1 hardening increment (2026-12-20, PR #89)

- **Session generation (H1/M4):** monotonic generation ticket on `session.ts` identity transitions; stale in-flight refresh success/fatal cannot adopt, expire or emit against a newer session, and only clears own inflight; regression tests for sign-out during refresh, account switch, stale fatal.
- **Consent fail-closed + recheck (H2):** pure `checkConsent` (`granted`/`required`/`offline`/`error`); foreground resume rechecks consent and dispatches `consent_required` on authoritative mismatch; transport-offline keeps the shell usable and retries on a bounded timer without gating; non-offline failure lands on `BootErrorScreen kind="consent"` with Retry/Sign out.
- **Hardware back (H3):** pure `backDecision` route table + one `BackHandler` subscription (course detail → Courses, auth steps visible back, verify → register, device limit/manage → sign-in with scoped-token cleanup, non-home tabs → Home, consent gate consumes back, root surfaces background).
- **Pagination (H4):** explicit `undefined`/`null` cursors in Courses and Subscription history; terminal page removes load-more and duplicates cannot append.
- **Boot truthfulness (H5):** font error and boot rejection land on `BootErrorScreen kind="boot"` with Retry remount; `SplashGateScreen` ready state renders loading instead of null; no blank dead-end.
- **Scoop bar geometry (H6):** scoop = segment + 12dp with smooth cubic falloff and corner clamp; rendered 60dp-high × segment−8 wide r22 primary-soft lens inside the bar (full width at edge destinations), active 5dp lower, 14×3 bronze indicator, travel widening 8dp, settle applied to lens and pocket, interruption retargets from current anchor; old 60dp width cap/10dp widening tests replaced.
- **Release URL + permissions (H7):** production config without `EXPO_PUBLIC_API_BASE_URL` embeds `null` (never emulator HTTP) and release runtime throws at boot; insecure/loopback URL supplied to production throws at build; `app.json` declares INTERNET only and blocks 8 unused merged permissions; release merged manifest = INTERNET + AndroidX self-defined permission only; debug manifest adds Expo/RN template `SYSTEM_ALERT_WINDOW` + cleartext only.
- **Medium fixes (M1–M8):** Sheet modal RTL; TextInput 1.3 font ceiling + LTR isolation for email/password; update sheet shell/course-detail only with persisted dismissal (`dpa.update.dismissed.v1`); native OTP paste routes through strict grammar while manual typing never auto-submits; resend errors mapped truthfully + device-limit action copy corrected; mock content = synthetic Psychiatry/Neuroscience/Behavioral Science with limit-honouring pagination including locked course; test-count record verified exact at baseline (638/80).
- **Tests / gates / artifacts:** forced `TURBO_FORCE=true pnpm check` 20/20, cached 0 — **684 tests / 91 files** (+46/+11 vs 638/80; mobile 171/34; 91 test files verified against source); contract unchanged; debug APK rebuilt 51,957,568 bytes sha256 `b4557441…`; 88 emulator receipts (21 screens × ar/en × light/dark + 4 narrow/font) with manifest; changed surfaces recaptured, unchanged kept; graphify code-only rebuild 4,555 nodes / 10,825 links / 239 communities at `8895cc7`; ADR-0036, spec 0014 amended, `docs/verification/INCREMENT-A1-HARDENING.md` §2; staging untouched.

### Added — A1 student Android app shell (2026-12-20)

- New `apps/mobile` (package `@dr-pargal/mobile`, Android application id `pro.ahmedsaleh.drpargal`, Expo SDK 58 / React Native 0.88, CNG prebuild, no router/EAS/OTA/Play): design foundation from `@dr-pargal/design-tokens` (all 32 colour roles, light/dark geometry-identical), Arabic/English shell using `@dr-pargal/i18n` (RTL via Yoga `direction`, explicit text alignment, `Intl` with explicit numbering systems; explicit CLDR plural fallback for Hermes where `Intl.PluralRules` is absent), typed navigation state machine, session manager with single-flight rotating refresh bound to the derived device id, device-management scoped session, and API client over `@dr-pargal/contracts`.
- Screens: splash/config gate (loading, essential update, maintenance, normal update sheet), welcome, sign-in, create account (form + closed state), verify email (six cells + paste pill, paste-only auto-submit), forgot password (request + token), consent gate, fourth-device refusal + limited device management, Home / Courses / course detail / My subscription (renewal quote + ledger history) / Account, session-expired and reconnect; four-destination floating scoop bar as one continuous SVG path (72/16/12/28dp, lens `min(segment−8, 60)`, 5dp active offset, 14×3 bronze indicator, 320ms travel, reduced motion, opaque-first with the glass gate constant null).
- Tests: 125 mobile tests / 23 files (pure + component via react-native-web + jsdom); total **638 tests / 80 files** (+125/+23 vs 513/57); forced `pnpm check` 20/20.
- Receipts: 84 emulator PNGs on Android 14 (API 34) with the debug APK + local contract mock (`apps/mobile/receipts/mock-api.mjs`): 20 screens × ar/en × light/dark + `verify`/`home` at 320dp and font scale 1.3; `apps/mobile/receipts/manifest.json` with SHA-256 and per-state mock drivers; staging untouched.
- Debug APK x86_64: 51,957,452 bytes, SHA-256 `467b1b26…`; no release APK signed; the generated Gradle release block still points at the debug keystore — release signing stays a controlled-host gate (verification §2.6).
- Register-flow return diagnosed as the RN dev-only double-tap-R reload triggered by the harness password (not an app defect; verification §2.2); emulator-only defects fixed: Hermes `Intl.PluralRules` crash (explicit CLDR plural), native splash hide retry, `src/app` Expo-Router auto-detection (moved to `src/runtime/services.tsx`), dev Metro monorepo root (`EXPO_NO_METRO_WORKSPACE_ROOT=1`), Arabic year grouping.
- Docs: ADR-0035, spec 0014, `docs/verification/INCREMENT-A1-APP-SHELL.md` (§1 checkpoint, §2 close-out), `docs/STATE.md`, `docs/SESSION-HANDOFF.md`.

### Fixed — B1–B4 hardening increment (2026-12-19)

- Consent selection is deterministic across locales: `GET /v1/app/config` consent and `GET /v1/consent/requirements` prefer the canonical Arabic row (`locale='ar'`) with English fallback; requirements returns newest-effective versions first so app-config mirrors its first item.
- GCRA limiter advances `tat` only for admitted requests (PostgreSQL 18 `RETURNING old.tat`): denied requests no longer compound debt, so a shared carrier-NAT address cannot be locked out beyond the limit/burst window; `penalise()` login lockout unchanged.
- Device list/revoke require an active `auth_sessions` row for unscoped access tokens (revoked device tokens now 401); scoped `device_management` tokens remain accepted. Supporting correction: `openStudentSession` signs `sid` from the inserted session row id (was a random UUID).
- Slug length is bounded end-to-end at 160 characters: `SlugSchema.max(160)`, migration `0015_slug_length` adds `courses_slug_len_ck` and `plans_slug_len_ck`; catalog cursor maximum is 220 chars within the existing 256 cap.
- Contracts generator emits canonical non-null components and `anyOf:[$ref,{type:"null"}]` for all six nullable reference sites; regenerated OpenAPI `e96bb757…` / client `aa1cfcbd…`; JSON Schema nullability assertions added (pre-existing admin quote defect included).
- Consent read-back is bounded in SQL (`limit 500`); consent routes run under the global auth bucket; display names reject C0/C1 controls plus bidi/zero-width/format characters on update and registration; dead legacy `AuthService.adminLogin` path and unused helpers removed (`csrfTokenFor` kept); two-active-releases ordering test added.
- Tests: forced `TURBO_FORCE=true pnpm check` 19/19, cached 0 — **513 tests / 57 files** (+15 / +1 vs B4, 498 / 56); migration `0015` is the 16th migration (28 tables unchanged); ADR-0034, spec 0013, `docs/verification/INCREMENT-B1-B4-HARDENING.md`; graphify update 3862 nodes / 8746 links / 200 communities (307/307 tracked code files).

### Added — B4 student entitlement read enrichment, history, subscription quote (2026-12-19)

- Enriched `GET /v1/entitlements` and `GET /v1/entitlements/{courseId}`: nested `plan {id, slug, name:{ar,en}, durationDays}` (duration from the ledger snapshot `plan_duration_days`; names from `plans` with catalog fallback), existing `grantedAt` as start, `expiresAt`, and server-computed `daysRemaining` (`ceil(ms/day)` from the database clock in the same transaction; null only for active lifetime; 0 when access is expired/revoked/absent). Expired grants keep plan/start/expiry with `active:false`; revoked/absent have null plan; disabled accounts and scoped/wrong-audience/missing tokens 401; authenticated API limits apply; list remains active-only. Admin `EntitlementSummary` unchanged (separate `StudentEntitlementSummary` schema).
- New `GET /v1/entitlements/history` (`listEntitlementHistory`): newest-first ledger order (`seq DESC`, derived expiry rank), keyset cursor `h1:<seq>:<rank>`, limit 1–100 default 20; strict safe projection `{kind, occurredAt, courseId, courseSlug, planBefore, planAfter, durationDays, amountPaidPiastres, deductedPiastres, remainingDays, newExpiry}` with kinds `grant|upgrade|renewal|revoke|refund|chargeback|expired`; derived expiry entry at `expires_at` placed directly under its grant; no reason, actor, source, externalRef, idempotencyKey or seq; cross-user isolation; disabled/scoped 401.
- New `GET /v1/entitlements/{courseId}/subscription-quote?planId=` (`studentSubscriptionQuote`): returns `action, planBeforeId, planAfterId, planBefore, planAfter, durationDays, remainingDays, fullPricePiastres, deductedPiastres, amountDuePiastres, newExpiry` from the same pure `quoteSubscription` rule; one shared `computeSubscriptionQuoteInTx` helper now serves student quote, admin quote, admin payment verify and admin grant (duplicated helpers removed); requires active account, active derived access on the course, and an active plan on that course; unknown/unheld/expired/revoked course and unknown/archived/foreign plan answer identical 404; shorter/equal-duration different/lifetime transitions 409 `PLAN_CHANGE_NOT_ALLOWED`; same plan answers 200 `renewal`; amount due clamped at zero; no client-supplied price/clock.
- Contract regenerated: `StudentPlanRef`, `StudentPlan`, `StudentEntitlementSummary`, `EntitlementHistoryKind/Item/Query/Response`, `StudentSubscriptionAction`, `EntitlementQuoteQuery`, `StudentSubscriptionQuote`; operations `listEntitlementHistory`, `studentSubscriptionQuote`; OpenAPI `f8923d12…` / client `06d22b40…`; ADR-0033; spec 0012; no migration (15 migrations / 28 tables unchanged).
- Tests: forced `pnpm check` 19/19 — **498 tests / 56 files** (+17/+1 vs B3); new `entitlement-read-history-quote.test.ts` 13 DB HTTP tests, contracts +3, contracts-gen +1; graphify clean rebuild 3,785 / 8,732 / 187 (305/305 tracked code files).
- Deploy: annotated tag `staging-2026.12.19.5` → `200327e`, receipt `20261219T164115Z`, pre-deploy dump `8a3d0cf9…`, post-deploy baseline `523f65da…`; live probe **22/22** synthetic with worker paused; baseline restored exactly from the post-deploy dump (rehearsed on dev scratch); worker unpaused; health 200/200; `verify-state: PASS`; rollback to `.4` code-only (no schema change).

### Added — B3 student catalog read API, bilingual course titles, lesson publication metadata (2026-12-19)

- `GET /v1/courses`: published courses only, one card per course, ordered `hasAccess DESC, slug ASC`, keyset cursor `v1:<0|1>:<slug>` (opaque, ≤256 chars), `limit` 1–100 default 20; `{id, slug, title:{ar,en}, hasAccess, expiresAt}` from `entitlement_access` inside `withSubject`; draft/archived absent even when owned; full student token only, active-status check, API limits.
- `GET /v1/courses/{id}`: published course and published lessons only, ordered by `position`, `{id, position, title:{ar,en}, durationSeconds, publishedAt, state:"available"|"locked"}`; `durationSeconds` stored as-is (0 = unknown); identical `404 NOT_FOUND` for unknown/draft/archived; invalid uuid `400 VALIDATION_ERROR`; no ratings/counts/discounts/progress/playback fields.
- Bilingual title fallback server-side: `ar = title_ar ?? title_en ?? title`, `en = title_en ?? title_ar ?? title` (blank treated missing); no invented translations.
- Migration `0014_bilingual_catalog` (15th migration; 28 tables unchanged; additive for rollback): `courses.title_ar`/`title_en` + checks + `title_en = title` backfill; `lessons.published_at` + `updated_at` backfill for published rows + `lessons_published_at_ck` + path-pinned non-definer trigger `app.set_lesson_published_at()` maintaining publication time on insert/status changes. Seed writes `title_en`/`published_at`; admin `createCourse` writes `title_en`. Subject metadata deliberately not added (ADR-0032 objection).
- Contract regenerated: `LocalizedText`, `CatalogCourseSummary`, `CatalogLessonState`, `CatalogLesson`, `CatalogCourseDetail`, `CatalogListQuery`, `CatalogCourseListResponse`, `CatalogCourseParams`; operations `listCourses`/`readCourse`; OpenAPI `0fede297…` / client `127b8e30…`; `catalog.*` Arabic/English copy; ADR-0032; spec 0011.
- Tests: forced `pnpm check` 19/19 — **481 tests / 55 files** (+16/+2 vs B2b); new `catalog.test.ts` 6 HTTP, `catalog-migration.test.ts` 8 DB migration/trigger/check, contracts +2, i18n assertions, admin `title_en` assertion; graphify clean rebuild 3,724 / 8,575 / 192 (303/303 tracked code files).
- Deploy: annotated tag `staging-2026.12.19.4` → `d8cae8d`, receipt `20261219T153145Z`, pre-deploy dump `a410fddf…`, post-deploy baseline `7ba120ed…`; live probe **20/20** synthetic with worker paused; baseline restored exactly from the post-deploy dump (rehearsed on dev scratch); worker unpaused; health 200/200; `verify-state: PASS`; rollback to `.3` code-only (no dump restore).

### Added — B2b profile update and consent read-back (2026-12-19)

- `PATCH /v1/auth/me`: strict `UpdateMeRequest` with optional `name` (trimmed 1–80 characters, no control characters, or `null` to clear) and `locale` (`ar`|`en`), at least one present; `email`, `password`, `role`, `status` and every other key rejected as `unrecognized_keys`; 200 returns updated `MeResponse`. One `withSubject` transaction guarded by `status='active'`, writes only `display_name`/`locale`/`updated_at` (existing grant; email has no UPDATE grant), and audits `auth.profile_updated` with changed field names only; full student token only (scoped `device_management` tokens 401), authenticated API limits plus auth bucket.
- `GET /v1/consent/records`: truthful per-policy read-back `{items:[{policyKind,textVersion,textSha256,acceptedAt}]}`, one item per stored `consent_records` row (terms and privacy keep their distinct hashes), newest `acceptedAt` first with deterministic tie-breaks, max 500; own rows only (RLS + explicit `user_id`); disabled/scoped/wrong-audience tokens 401. Existing `terms_privacy` acceptance/requirements/registration unchanged (recorded limitation).
- Contract regenerated: `UpdateMeRequest`, `ConsentPolicyKind`, `ConsentHistoryItem`, `ConsentRecordsResponse`; operations `updateMe`/`listConsentRecords`; OpenAPI `06ada16a…` / client `588d17c6…`; ADR-0031; spec 0010; no migration (14 migrations / 28 tables unchanged); `profile.*`/`consent.*` Arabic and English copy.
- Tests: forced `pnpm check` 19/19 — **465 tests / 53 files** (+12/+1 vs B2); new `profile-consent.test.ts` 9 DB HTTP tests; TDD RED→GREEN recorded; graphify clean full rebuild 3,666 nodes / 8,391 links / 196 communities.
- Deploy: annotated tag `staging-2026.12.19.3` → `0eb1bd6`, receipt `20261219T151727Z`, pre-deploy dump `4dc29a14…`, post-deploy baseline `96352e2f…`; live probe **25/25** with synthetic data, worker paused, baseline restored exactly; rollback to `.2` is code-only.

### Added — B2 device registry, three-device cap, scoped device-management session (2026-12-19)

- Derived distinct-active-device model over `auth_sessions` (active = `revoked_at is null and expires_at > at`), cap **3** per account; atomic enforcement at login and email/verify in one `withSubject` transaction with a per-user `pg_advisory_xact_lock`, so concurrent fourth-device sign-ins cannot both take the last slot; re-login on an active device takes no slot.
- Fourth-device refusal: `403 DEVICE_LIMIT_REACHED` (`error.DEVICE_LIMIT_REACHED` ar/en) only after the real password and eligibility checks; queues a 15-min, 5-attempt, single-use 6-digit code salted with `(user_id, device_id)` (sealed outbox, `device_management` email template); audit `auth.device_limit_refused` (`denied`).
- `POST /v1/auth/device-management/verify` consumes the code atomically and returns a 10-min token `scope=device_management` with **no refresh token and no session row**; `readStudentClaims` refuses any `scope` claim on me/consent/entitlements; `GET /v1/devices` (devices, maxDevices, notices) and `DELETE /v1/devices/{deviceId}` accept a full student token or the scoped token only; revoke frees the slot and kills the device's refresh token; cross-user revoke answers the same 404.
- Freeing rules: logout (same per-user lock) frees a slot only when it revokes the device's last active session; refresh rotation never extends the absolute 30-day expiry; a session is inactive exactly at `expires_at`.
- Migration `0013_device_registry.sql` (14th): `device_notices` (RLS own-row SELECT, `dpa_app` SELECT only), `auth_tokens_kind_ck` + `device_management`, one-time trim of existing >3-device accounts to the 3 most recently active (recency desc, device_id asc) with one notice row and one `auth.devices_trimmed` audit row per account; 28 tables.
- Contract: `DEVICE_LIMIT_REACHED`; `DeviceManagementSession`, `DeviceListResponse`, `DeviceSummary`, `DeviceNotice`, `DeviceParams`, `DeviceManagementVerifyRequest`; OpenAPI `f18c4462…` / client `21196f7f…`; ADR-0030; spec 0009; archify workflow diagram (4 gates pass); verification record.
- Tests: forced `pnpm check` 19/19 — **453 tests / 52 files** (+30/+2; api 197/18, contracts 39/1, i18n 13/1, db 34/2); concurrent sign-in race, concurrent code redemption, expiry boundary, logout last-session, cross-user denial, trim rules and RLS.
- Deploy: annotated tag `staging-2026.12.19.2` → `db76701`, receipt `20261219T143427Z`, pre-deploy dump `a3a39f53…`, 14 migrations; live probe **21/21** with synthetic data, worker paused, baseline restored exactly from the post-deploy dump (`82ebf86b…`); rollback to `.1` is code-only (emergency; removes cap enforcement), full rollback restores the pre-deploy dump.

### Added — B1 app-config update gate runtime and contract reconciliation (2026-12-19)

- `GET /v1/app/config` implemented (was contract-only, KI-11): the latest active `app_releases` row drives min/latest/essential/`apkUrl`/sha256/`releaseNotesUrl`; `updateRequired = current < min || (essential && current < latest)`, `updateAvailable = current < latest && !updateRequired`; draft/revoked rows ignored; `404 NOT_FOUND` when no active release exists.
- Maintenance and message: `app_config` key `maintenance` = `{"enabled": boolean, "message": {ar, en} | null}` (absent = off; malformed = 500), message returned only while maintenance is on; release notes URL stored per release (migration `0012`, nullable `https://` ≤ 2048); contract reconciled to spec 0001 names (`apkUrl` replaces `downloadUrl`; `releaseNotesUrl`, `maintenance`, `message` added; `consent` nullable from the current terms policy; `features.minorsEnabled` false).
- Unauthenticated and rate-limited: shared 400/s bucket plus `appConfigIp` per-IP GCRA (600/min, burst 300); `400`/`404`/`429`/`500` error paths; no student data.
- Contract regenerated: OpenAPI `f754d240…`, client `81b54411…`; ADR-0029; spec 0001 rewritten to the published contract.
- Tests: forced `pnpm check` 19/19 — **423 tests / 50 files** (+22 / +2; API 182/17, contracts 33/1, db 27/1 applies 13 migrations). TDD RED→GREEN recorded. S0 physical-device proof is **blocked** (no device attached): `docs/verification/STUDENT-APP-S0.md`.
- Evidence: `docs/verification/INCREMENT-B1-APP-CONFIG.md`; migration `0012_app_release_notes.sql`; deploy tag `staging-2026.12.19.1` → `b78ff86`, receipt `20261219T140055Z`, pre-deploy dump `9c4a62bc…`, 13 migrations, monitor 9/9, live probe 14/14 with baseline restored; rollback to `.4` needs no dump restore; graphify 3,734 nodes / 8,045 links / 205 communities. S0 remains blocked on a low-end device.

### Fixed / Changed — dashboard correction round, 11 owner-assigned defects (2026-12-18, PR #69 + #70 + #71 + #72; deployed `staging-2026.12.18.4`)

- **Behavior truth.** Global search: grouped live students/payments results over the existing `q` endpoints, loading and no-results states, Enter → `/students?q=` with the destination field populated and the list actually filtered, choosing a row opens its detail, one clear control named **Clear search** (native cancel removed). Course detail: localized **Duration** header (no `{minutes} minutes` placeholder), **Registered** vs **Last updated**. Overview: **Payments awaiting verification = `orders.status='pending'`**, computed by the endpoint and rendered with its definition (staging **2**, same as the Payments pending filter). Audit: migration **0011** adds `denied`; a step-up refusal before execution is **Denied**, a real export error is **Failure** (`details.reason=export_failed`), an export with confirmation is **Success**. Grant access / Record payment: primary disabled with a visible, referenced **Still needed …** line until every required choice exists.
- **Table system.** Table default is normal wrapping; numeric columns are nowrap by construction and count/date columns opt in; `.mono` and audit actor/target no longer break anywhere; audit truncation keeps full text in the DOM + title; `BreakableEmail` allows wrapping after `@ . - _` only; record cards follow the same rule. New `layout-content-wide` 1600 px token (design-tokens **0.4.0**, 117 root / 76 invariant) applies at **≥1800 px**; the 1120 px reading measure is unchanged below. Receipt: **160 cells** (8 surfaces × 320/390/768/1440/1920 × ar/en × light/dark) — **0 document overflow, 0 mid-token breaks, 0 wrapped money/count/date/status/action**.
- **Consistency.** Reports date fields open a token-styled in-system calendar (no native `input[type=date]`), locale week start (Saturday `ar` / Sunday `en`), Arabic-Indic/Latin digits per locale, viewport-clamped at 320, keyboard navigation and focus return; dates use the locale short form everywhere. Numerals: Arabic-Indic for `ar`, Latin for `en`; identifiers stay Latin; numeric input accepts both systems and normalises to ASCII (`١٥٠٠` now parses). Course actions bind label+title+icon: Publish/`eye`, Archive/`archive`, Restore/`retry`; published lecture Unpublish/`eye-off`; Upcoming lectures is two columns with 40 px rows and a one-line empty state.
- **Tests/receipts.** Forced `pnpm check` 19/19, **401 tests / 48 files** (api 162/15, admin 29/6, db 27/1 applies 12 migrations); contrast **332/0**; matrix **20+8/0**; parity **0 px**; motion 0; performance pass (JS **149.7 KB gzip**, p95 16.7–16.8 ms, 0 >50 ms); rulings 0; usability **60 layout / 40 state / 16 parser / 5 races / 15 surfaces / 7 privacy / 84 button sweep / 16 topbar / 8 focus / 2 keyboard / 6 zoom / 4 forced colours / 5 motion**, 0 failures; corrections 160/0; consistency 0; action labels 36/0.
- **Deploy.** Annotated tag `staging-2026.12.18.4` → `9516a5f` (previous `.3` → `9205116`); receipt `20261218T184352Z`; static index `15c4a7f8…` = fresh build; pre-deploy dump `16ed286f…`; **12 migrations**, constraint `success|failure|denied`; health 200/200, dashboard origin 200, edge 302, site 200 / `/admin` 404, loopback admin 403 `GATE_REQUIRED`; gate 1 allow / 0 service tokens; deployed-bundle probe 0 failures; rollback to `.3` needs no dump restore. Evidence: `docs/verification/INCREMENT-6-DASHBOARD-CORRECTIONS.md`; ADR-0028.

### Changed / Added — integrated confirmation-code paste experience and table action labels (2026-12-18, PR #66 + PR #67; deployed `staging-2026.12.18.3`)

- Table action labels: root-cause fix in `DataTable`/CSS — action cells content-sized, buttons single line, long data columns absorb compression; 36-state receipt `apps/admin/receipts/action-labels.json` (Students Grant, Plans Edit, Settings Revoke sessions, ar/en, 320/390/768/1440) 0 failures.
- One integrated `OtpCode` component (shared by `/signin` step 2, step-up modal, `/enrol`): label-row Paste/لصق pill (48px hit, 32px opaque face, full aria-label), six fluid LTR 48px cells (35.7→48px, zero overflow at 320), reserved 44.3px status line; strict clipboard grammar (6 digits, 3+3 space/hyphen, Arabic-Indic/Eastern Arabic normalization, unrelated six digits rejected); 10 explicit phases (idle, reading, filled, verifying, success, invalid_code, clipboard_denied, clipboard_invalid, rate_limited, network); auto-submit only on complete paste/autofill, manual/partial never; one-request race lock; reduced motion removes stagger/shake/check scale; error truth per surface (challenge expiry returns to credentials, step-up refusal closes success + action error, enrolment password gate and `PASSWORD_BREACHED` do not mark code invalid).
- Root narrow-layout fix: topbar wordmark breakpoint extended to 383px (360px step-up host page was 16/23px overflow); 16-state breakpoint probe 384–1023 wordmark visible, ≥1024 sidebar brand, all 0 overflow; general `.btn` nowrap proven across 84 states/612 buttons at 320/360/390 with 0 failures.
- Tests/receipts: forced `pnpm check` 19/19, **380 tests / 43 files**; usability 60 layout / 40 state / 16 parser / 5 races / 15 surfaces / 7 privacy / 84 button sweep / 16 topbar / 8 focus / 2 keyboard / 6 zoom / 4 forced-colors / 5 motion / 0 failures; contrast 332/0; matrix 20+8/0; parity 0px; motion/performance/rulings 0 failures; 16 curated screenshots (3.13 MB).
- Deploy: annotated tag `staging-2026.12.18.3` → `9205116` (previous `staging-2026.12.18.2` → `f649b6f`); receipt `20261218T171032Z`; static index `3d5c442d…` = fresh build; health 200/200; edge 302; landing 200; `/admin` 404; no migrations; deployed-bundle probe 0 failures; rollback to `.2` via `DPA_DEPLOY_PREVIOUS=staging-2026.12.18.3 bash infra/scripts/deploy-staging.sh staging-2026.12.18.2`. Graphify 3,495 nodes / 7,906 links / 193 communities on `9205116`.
- Evidence: `docs/verification/INCREMENT-6-OTP-PASTE-REDESIGN.md`.

### Added — subscription upgrade rule, expiry, and plan-scoped counts (2026-12-18, Part 1, PR #61)

- Migration `0010_subscription_upgrade.sql`: ledger snapshot columns (`plan_id`, `plan_duration_days`, `amount_paid_piastres`, `deducted_piastres`, `remaining_days`, `previous_plan_id`, `expires_at`), expiry-aware `entitlement_access`, extended `app.append_entitlement`; legacy grants map to their same-course plan with finite expiry migration day + plan duration — **11 active accesses / 10 active students before → after**, per-plan counts monthly 5 / term 2 / lifetime 3 / physics 1 = 11; append-only trigger re-enabled.
- Pure rule `services/api/src/entitlements/subscription.ts`; quote route `GET /v1/admin/students/:id/subscription-quote?planId=`; payment/grant paths require `planId` and recompute amount due; per-plan counts scoped by `plan_id`; dialogs select a plan and show the server quote; contracts regenerated (OpenAPI `1b373dc2…`, client `bfec8fb7…`); ADR-0027, spec 0008, architecture diagram.
- Worked example: 49,900/30d, 20 remaining whole days → upgrade 129,900/120d: deducted 33,267; due 96,633; expiry 120 days; one access row on the term plan.
- Tests: 369/42, `pnpm check` 18/18 forced; graphify 3384 nodes / 7601 links / 174 communities.
- Evidence: `docs/verification/INCREMENT-6-UPGRADE-LABELS-UI.md` §1.

### Fixed — labels with true definitions (2026-12-18, Part 2, PR #62)

- Overview/Reports KPI label **Active accounts** / **الحسابات النشطة** — **8**, `users.role='student' AND status='active'`; 3 pending are excluded, not-disabled would be 11.
- Plans ledger access label **Students with active access** / **الطلاب الذين لديهم وصول نشط** — **10** distinct students with active access (holders 8 active + 1 pending + 1 disabled); old `Active students` / `الطلاب النشطون` removed from both surfaces.
- i18n test RED→GREEN **11/11**; rendered 4-cell probe (light/dark × ar/en) 0 problems.
- Evidence: `docs/verification/INCREMENT-6-UPGRADE-LABELS-UI.md` §2.2.

### Fixed — paste code, 320/390 overflow, active-access header and definition rows (2026-12-18, Part 3, PR #63; deployed `staging-2026.12.18.2`)

- **Deploy:** annotated tag `staging-2026.12.18.2` → `f649b6f` (previous `staging-2026.12.18.1`), receipt `20261218T144922Z`, static index `83b9367b…` = fresh build, health 200/200; migration `0010` applied (11 migrations, 27 tables); pre-deploy dump `/root/.hermes/backups/drpargal-parts123-deploy-20261218T144810Z/dpa_stg-pre-0010.dump` sha256 `54a38829…` (153,022 B; 372 TOC / 28 table-data). Rollback to `.1` requires restoring the pre-0010 dump or recreating the old `app.append_entitlement` signature (spec 0008 §6). Live read-only: 11 active accesses / 10 students, per-plan 5/2/3/1 = 11, 18/18 grants plan-assigned, audit 86 unchanged, labels/numbers ar/en 4 cells, deployed bundle 0 overflow at 320/390, paste 6/6, gate unchanged, monitor 9/9 failing 0.

- Paste-code button on `/signin` step 2, the step-up modal and `/enrol`: `OtpField` reads the clipboard once in memory, requires exactly six digits, fills the cells, shows localized denied/invalid messages (`role="alert"`), clears on typing; a refused code shows the localized error. No logging, storage, cookie or clipboard write (usability receipt 6/6 surfaces; probe code absent from console/storage).
- 320/390 horizontal overflow on Students and Settings fixed at root: grid/flex children constrained (`min-inline-size: 0`, `grid-template-columns: minmax(0, 1fr)`), record and table values wrap (`overflow-wrap: anywhere`); snapshot probe **0 px / 0 offenders** in 16/16 narrow cells (was 5 / 87 / 17 / 70 px), 28/28 desktop states 0, desktop DOM structure unchanged; bottom bar no longer follows an expanded document.
- Students active-access column header on one line in both languages (DataTable applies `cell--nowrap` to `th` for `nowrap` columns).
- Settings security label→value rendered text gap **16.0 px** in both languages (was 59.1–150.6 px); content-sized `max-content` label track with the 16 px token gap; stacked mobile layout unchanged.
- Tests/receipts: `pnpm check` forced 18/18 — **371 tests / 42 files**; contrast **282 pairs / 0 failures**; visual matrix **20 overview + 8 sign-in states / 0**; parity **0 px**; motion 0; performance budgets pass (JS 141.7 KB gzip, p95 16.7 ms, 0 frames >50 ms); rulings **28+4 / 0**; usability **24 layout + 6 paste / 0**. New `tools/receipts/usability.mjs` receipt.
- Out-of-scope pre-existing: `/signin` step 2 at 320 px overflows 49 px (fixed 48 px OTP cells; unchanged).
- Evidence: `docs/verification/INCREMENT-6-UPGRADE-LABELS-UI.md` §3.1–3.2.

### Fixed — dashboard UI defects, task 4: subscriptions and dialogs (2026-12-18)

- Plans: per-plan `accessCount` is real (plans read runs under the active admin RLS subject; PATCH transaction too) — 7/3/1/7 instead of 0/0/0/0; `AdminPlanSummary.courseTitle` added (OpenAPI `69059151…`, client `3c951336…`) and the Course column shows the title, not the slug.
- Dialogs: Grant access (header flow) and Record payment choose a student by name or email through a new searchable `StudentPicker` (combobox over `/v1/admin/students?q=`, keyboard + listbox states, selected row + Change); only the resolved id is sent; step-up/authorization unchanged.
- Arabic course selector: `<option dir="auto">` fixes the reversed English-title order (`[SYNTHETIC TEST] Physics Lab`, was `Physics Lab [SYNTHETIC TEST]`).
- Tests: API 137/137 (RED 2 → GREEN), contracts 31/31, fixtures 15/15, receipts 28/28 matrix / 0 failures; picker POST bodies verified with resolved ids.
- Evidence: `docs/verification/INCREMENT-6-UI-FIXES.md` §Task 4.

### Fixed — dashboard UI defects, task 3: tables (2026-12-18)

- Payments: API orders `created_at desc, id desc` with a composite keyset cursor (strict validation), adds `q` search (student name/email) and the SPA search field/status filter with 10 rows per page (`Page 1`…`Page 3` on 21 staging rows); contract regenerated.
- Audit log: fixed balanced columns (Date 19%, Action 19.5% no-wrap, Actor 16.5%, Outcome 14%, Target 31%; min 960 px with wrapper scroll); action codes no longer break mid-word; dates stay on one line.
- Course row actions use the standard outlined `secondary` Button; upcoming-lecture durations follow their titles (12 px gap); pagination wraps below 480 px (fixes a 12 px `/payments@320 en` overflow found in verification).
- Tests: API 136/136 (ordering, cursor walk, search, invalid cursor), contracts 31/31, receipts 28/28 matrix / 0 parity / 0 rulings failures.
- Evidence: `docs/verification/INCREMENT-6-UI-FIXES.md` §Task 3.

### Fixed — dashboard UI defects, task 2: display rules (2026-12-18)

- Design-tokens 0.3.0: additive `muted-soft` role (light `#ECECE5`, dark `#212D2A`) fixes the muted status pill (dark contrast vs surface 1.00:1 → 1.24:1, text 5.58:1); the 31 prior roles stay pinned; contrast matrix 278 → 280 pairs, generated `tokens.css` sha256 `cb1932db…`.
- Dates: `Column.nowrap` keeps date/time cells on one line in both themes and languages (Students 13/13, Settings 12/24 wrapped → 0); Reports date range uses a localized `DateField` (Intl order and numerals, native picker via a hidden date input) instead of the browser-locale native display.
- Audit pagination: migration `0009_admin_audit_total` (SECURITY DEFINER, `dpa_app` only), `total` on `AdminAuditListResponse`, locale numerals and “Page n of m” (`صفحة ١ من ٤`); DB 25/25, API 135/135.
- Settings security: labels and values share a 12rem/1fr grid (gap 16 px, was 800+ px); duration units spelled out (`15 minutes` / `8 hours`, `١٥ دقيقة` / `٨ ساعات`).
- Receipts: rulings adds settings pagination and defs-gap assertions (old build RED → 0 failures); `run-all.sh` 28/28 matrix, 0 parity delta, contrast 282 pairs.
- Evidence: `docs/verification/INCREMENT-6-UI-FIXES.md` §Task 2.

### Fixed — dashboard UI defects, task 1: overview chart axes (2026-12-18)

- Revenue chart now draws y-axis value labels at the three gridlines (max, half, zero, formatted in the locale's numerals and currency) and five weekly x-axis labels (three at phone width), laid out in a `dir="ltr"` grid so time runs left to right in Arabic and English and each label uses `<bdi>` for its own reading direction. Only the first/last label and the reversed RTL labels are fixed; plot, data-table disclosure, legend and tokens are unchanged.
- `tools/receipts/rulings.mjs` replaces its placeholder chart check with measured assertions (plot dir, path direction, 3 numeric y labels left of the plot, x labels in order matching the first/last week, counts); pre-fix 10 failures, post-fix 0; `run-all.sh` 28/28 matrix, 0 parity delta, receipts regenerated.
- Evidence: `docs/verification/INCREMENT-6-UI-FIXES.md` §Task 1.

### Added — step-up elevation window for routine section mutations (2026-12-15, ADR-0026, migration 0008)

- Owner ruling recorded in ADR-0026 and spec 0006 §2.3a: one successful confirmation opens a ten-minute elevation window bound to the admin session for routine section mutations (`entitlement.grant`, `entitlement.revoke`, `payment.verify`, `course.create`, `course.publish`, `lesson.create`, `lesson.publish`, `plan.create`, `plan.change`). Per-action actions always need a fresh single-use confirmation even inside the window: `payment.refund`, `report.export`, `student.disable`, `student.enable` (ambiguous account-re-enable, held per-action), `settings.security.update`, `owner.session.revoke`.
- `admin_sessions.elevated_until` (migration `0008`, grant `UPDATE (elevated_until)` to `dpa_app`; 9 migrations, 27 tables). `stepUp` for a routine action sets `now + 600 s` on the confirming session row and returns `expiresIn: 600`; per-action confirmation and consumption never write the column. `requireStepUp` accepts a routine action with no token only while the session window is open; a presented token is still validated and consumed exactly as before; the refusal envelope (`403 STEP_UP_REQUIRED`, `details.action`) is unchanged for both classes.
- Window closes on expiry, logout, idle-lock revocation, reuse revocation, and `owner.session.revoke`; a new session starts with no window; another session of the same owner cannot use it. Settings `stepUpMinutes` reports 10.
- Tests: routine refused before confirmation, allowed after one confirmation across all routine actions, per-action refused inside the window without fresh confirmation and allowed with it without extending the window, expiry, session binding, idle lock, sign-out, and audit rows for every allowed and refused attempt in both classes. Tool-target tests RED first (6 failed / 45 passed), then 51/51 admin API and 31/31 contracts; forced `pnpm check` **18/18 tasks, 338 tests / 40 files**; gitleaks 0 leaks, semgrep 1 known accepted KI-30, trivy 0 vulns/0 secrets + known static Dockerfile DS-0002, pnpm audit 1 moderate dev-only, shellcheck clean.
- Merged PR #54 (`69af18d`) under owner approval; deployed as annotated tag `staging-2026.12.15.4` (receipt `20261215T215753Z`, health 200/200, monitor 9/9). Synthetic-identity live proof 36/36 checks: all 9 routine actions in one window after one confirmation, read-backs, per-action refused then allowed with fresh confirmation without extension, second session refused, audit delta 16/16 reconciled, seed restored, zero temporary artefacts, owner/Mohamed/gate untouched; owner checkpoint prepared (`docs/verification/INCREMENT-6-TASK5-STEPUP.md` §8).

### Fixed — F1 audit list 500 after no-target refusal rows (2026-12-15, PR #52, tag `staging-2026.12.15.3`)

- Create paths (`payment.verify`, `course.create`) now write `NULL`, never `""`, for a failure target that does not exist; `insertAudit` also normalises `""` to NULL.
- `GET /v1/admin/audit` normalises legacy `target_id=''` rows to `null` on the read path (`nullif`); the strict contract (`min(1).nullable()`) is unchanged, no append-only audit row is edited or hidden, no migration.
- Two DB-backed regression tests: a no-target refusal writes NULL and lists correctly; four legacy empty-target rows list as null while pagination returns every audit row and the database rows stay untouched. Pre-fix target file 3 failed / 27 passed; post-fix 30/30; forced `pnpm check` 18/18, **332 tests / 40 files**.
- Live on staging: audit list 200 with 37/37 rows after a fresh refusal row 37 (NULL target); legacy rows 9/11/23/25 list as null; seed, gate, Mohamed placeholder and owner session unchanged; previous tag `staging-2026.12.15.2` recorded for rollback.
- Evidence: `docs/verification/INCREMENT-6-TASK4-F1.md`.

### Added — gate-bound owner self-enrolment (2026-12-15, migration 0007 + enrolment API/SPA)

- Migration `0007`: `admin_enrolments` (hashed single-use token, expiry, consumed_at) with own-row RLS; own-row insert/pending-secret grants on `admin_totp`. Applies from zero and re-runs as a no-op: 8 migrations, 27 tables.
- `POST /v1/admin/enrolment/begin` returns an `otpauth://` URI once under the existing Access-JWT gate; `POST /v1/admin/enrolment/complete` sets the owner's own password and confirms TOTP in one transaction (consumes the token, confirms `admin_totp`, writes `admin.enrolment.completed`). The gate exposes the verified email to the route; token ownership is bound to that owner; no session is issued.
- `/enrol` SPA page renders the QR locally with `qrcode-generator@1.4.4` (MIT, pinned exact, zero deps); token travels in the URL fragment and request bodies only. `admin:provision` now only prepares rows and the single-use token (30-minute default) and never generates or prints a password or TOTP secret.
- ADR-0025 supersedes the CLI-generated credential clause of ADR-0024 §2; spec 0007. No password set, no TOTP enrolled, gate unchanged.

### Added — Increment 6 admin auth foundation (2026-12-15, migration 0006 + admin API)

- Migration `0006`: `admin_sessions`, `admin_step_ups`, `admin_totp`, `lessons`, `plans`, `audit_log.outcome`, the at-most-two-active-admins trigger (advisory-locked), RLS on the credential tables and the admin read policies. Applies from zero and re-runs as a no-op: 7 migrations, 26 tables.
- Two-step sign-in: email + password returns a five-minute challenge; the six-digit TOTP creates the session, sets `__Host-dpa_admin` and returns a 10-minute admin-audience access token held in memory only. TOTP step burn is a compare-and-swap; a replayed rotated refresh token is treated as reuse and revokes the family.
- Idle 15 minutes and absolute 8 hours enforced server-side; CSRF with a dedicated secret; one-use action-bound step-up tokens.
- The Access gate is mounted once on `/v1/admin/*` before the routes, so it covers the entitlement router too. Fails closed.
- Contracts: a status documents every cause it can carry (`x-error-code` + `x-error-codes`); a POST either declares an `Idempotency-Key` or records why not.
- Full forced gate 17/17 tasks, **283 tests** in 10 suites; evidence `docs/verification/INCREMENT-6-ADMIN-FOUNDATION.md`, including the adversarial review and its dispositions.
- No SPA section work, no deploy, no public launch.

### Added — D1 token extension (2026-12-15, `packages/design-tokens` 0.2.0)

- The D1 dashboard layer: 31 colour roles, 115 root variables, 40 dark overrides and 75 theme-invariant variables; legacy nine semantic names remain as aliases over the approved palette.
- `renderTokensCss()` and the committed `apps/admin/src/styles/tokens.css`, with a byte-identity and sha256 test.
- 278-pair contrast matrix (139 per mode), 0 failures; 12 token tests across 3 files. Receipt `docs/verification/INCREMENT-6-TOKENS.md`.
- No admin code, API, migration or deploy in this change.

### Changed — D1 review corrections and dispositions (2026-12-15, docs only)

- Spec §7 now lists **36 components**, adding **BottomBar (#35)** and **FixedActionBar (#36)** with variants and required states, applying the two mobile components required by R-1 and R-6.
- Spec §10.2 now requires **chart time left-to-right in both directions** (R-2): plot container `dir="ltr"`, earliest point at the left, labels localized, no mirroring; the pre-ruling "charts mirrored" line is removed.
- The approval record §4 records both corrections; §5 dispositions the two MEDIUM findings — PageHeader primary action versus FixedActionBar (one primary per section at any breakpoint) and the Arabic bottom-bar labels (proposed `نظرة عامة`, `الطلاب`, `المدفوعات`, `الكورسات`, `المزيد` / Overview, Students, Payments, Courses, More; RTL icon and active-indicator mirroring confirmed).
- No owner ruling is changed; R-1 to R-6 remain exactly as recorded.

### Added — D1 approval and Increment 6 opened (2026-12-15, docs only)

- `docs/design/D1-APPROVAL-2026-12-15.md`: owner approval of the D1 design system and the six rulings — four-destination bottom bar plus More, left-to-right chart time, four KPI cards plus chart plus table, centered desktop sign-in card, bronze as small touches, and the fixed mobile primary action only in sections with a repeated action; includes the implementation reading of each ruling.
- `docs/adr/0024-admin-dashboard-surface.md`: the admin surface architecture — `dashboard.ahmedsaleh.pro` behind Cloudflare Access and an origin Access-JWT check, exactly two owners enforced in the database, two-step email/password + TOTP sign-in, `__Host-` refresh cookie with a 10-minute in-memory access token, 15-minute idle / 8-hour absolute, dedicated CSRF secret, one-time step-up, audit by name, migration 0006, and the React/Vite single component tree.
- `docs/specs/0006-increment-6-admin-dashboard.md`: the Increment 6 build contract — seven sections, requirements, API surface, migration, acceptance criteria and evidence plan.
- STATE and session handover record the approval; no code, token merge, migration or deploy in this PR.

### Added — D1 design round (2026-12-12, design system proposal; docs and evidence only)

- `docs/design/D1-DISCUSSION-2026-12-12.md`: ten findings with evidence, rejected alternatives and decisions; real panel results, including the failed design-director route and the labelled substitute review.
- `docs/design/D1-DESIGN-SYSTEM-2026-12-12.md`: additive dashboard layer over the landing identity — 31 colour roles / 115 root variables, 34 components with states, seven breakpoints, table-to-card mapping, motion system, performance budget, accessibility proof and sign-in/session UX.
- Evidence under `design/d1/`: token prototype, 8 review images (2×), contrast (278 pairs, 0 failures), parity (0.00 px), audit (0 overflow, 0 small targets, max 2 blurred surfaces), glass cost, and `verification-2026-12-12.txt` (46/46 checks).
- No dashboard code, token merge or deploy. Six owner decisions remain open: chart time direction, overview density, sign-in composition, bronze level, mobile primary action, and mobile navigation.

### Added — Phase 1 Increment 12 (2026-12-11, multi-provider email transport; branch `feat/email-provider-failover`)

- New `packages/email`: Resend, Mailjet, and Brevo adapters behind one ordered chain; Resend primary (true `Idempotency-Key`, 24 h), Mailjet backup (no idempotency), Brevo third by configuration.
- No-duplicate semantics: rejections fail over; ambiguity never does. An ambiguous Resend timeout is retried once with the same key; an ambiguous Mailjet/Brevo result is an honest dead letter (`ambiguous_delivery`).
- Circuit breaker (3 failures, 5 min doubling to 1 h), 90% soft daily caps, and a durable attempt ledger.
- Migration `0005`: `email_delivery_attempts`, `email_provider_daily`, `email_provider_health`; grants with no `DELETE`; RLS-exempt with written reason.
- Worker `DPA_EMAIL_TRANSPORT=chain`; monitor ninth signal `email_transport`; alert delivery uses the same chain through `/usr/local/sbin/drpargal-alert-send`; weekly `drpargal-email-warmup.timer` proves the backup provider.
- Full forced gate 17/17 tasks, 263 tests; 34 email tests and 18 worker tests. ADR-0023; evidence `docs/verification/INCREMENT-12-EMAIL-TRANSPORT.md`.
- Merged as `df3d03b` via PR #33 under owner approval and deployed as `staging-2026.12.11.3`; live Resend and Mailjet sends accepted on the owner keys, the forced-failure drill delivered from Mailjet exactly once, both backup warm-ups and the monitor alert path delivered, 22/22 tunnel smoke, nine monitor signals green. Received-header authentication (SPF/DKIM/DMARC) remains pending (no inbox access).

### Added — Phase 1 Increment 11 (2026-12-11, security hardening; merged as `3c8efe3` via PR #27, live on `staging-2026.12.11.2`)

- **KI-46:** outbox delivery payloads are sealed with AES-256-GCM under `DPA_KEY_KEK` (whole `params` object, per-message IV, template as AAD); the worker fails closed on an unauthenticated payload; dedupe keys carry no secret. No plaintext reset token or verification code exists at rest.
- **KI-47:** authenticated API rate limits wired on both student entitlement reads (per-user, per-IP, global bucket); `429` with `Retry-After` declared in the contract.
- **KI-48:** password-reset confirmation is a single conditional transaction (consume, password, token invalidation, session revocation, audit).
- **KI-49:** refresh rotation is compare-and-swap; concurrent use of one token succeeds at most once and the lost race revokes the family.
- Four attack tests fail before the fix and pass after; suite 236 tests / 30 files. ADR-0022; evidence `docs/verification/INCREMENT-11.md`.

### Added — Phase 1 Increment 10 (2026-12-11, exit gate; merged as `f712f18` via PR #26)

- Phase 1 backend exit gate report `docs/verification/INCREMENT-10-GATE.md`: **gate result CONDITIONAL** — functional exit evidence complete, security acceptance withheld pending four MEDIUM defects (KI-46 to KI-49). Includes the forced test suite, capped static scans, OWASP Top 10:2025 and API Top 10:2023 checklists, two independent reviews, spec 0004 disposition, known-issue counts, what the backend proves and does not prove, and the D1 entry conditions.
- Staging deployed from annotated tag `staging-2026.12.11.1` so the Increment 9 logging middleware is live: request log line with a single `request_id`, 22/22 authenticated smoke through the tunnel, previous tag recorded for rollback.
- `docs/specs/0004-backend-requirements.md` reconciled: 80/80 rows dispositioned (63 implemented, 4 split, 5 scheduled, 4 deferred, 2 rejected, 1 owner action, 1 not applicable).
- `docs/STATE.md` known issues converted to a numbered register with decidable counts (58 entries).
- Documentation corrections: ADR-0018 and ADR-0021 status lines, the monitor state path, and the stale reconciliation/Brevo notes.

### Added — Phase 1 Increment 9 (2026-12-11, merged as `eebc7bf` via PR #24)

- Shared JSON logger with two-sided redaction (`packages/core`); request-ID middleware at the API boundary, with the response header, request line, and error line sharing one ID; `json-file` rotation 10 MB × 3 on all five staging services.
- `drpargal-monitor`: eight signals, three consecutive failures open one alert, one recovery clears it, six-hour re-notification, 0600 state and ledger.
- `drpargal-reconcile`: daily reconciliation through the existing CLI; DSN by environment name only; a mismatch raises a monitor alert.
- Brevo transactional transport for the outbox worker (`log` default, `brevo` opt-in) and ar/en email templates in the i18n catalogs.
- `scripts/monitor-guard.sh` in `pnpm check` and CI; evidence `docs/verification/INCREMENT-9.md`; ADR-0021.

### Added — Phase 1 Increment 8 (2026-12-11, merged as `fee7e27` via PR #22)

- Backup path: `pg_dump --format=custom` of `dpa_stg` every 6 hours from the running PostgreSQL 18.7 container, restic-encrypted to Cloudflare R2 `dpa-backup`, retention 7 six-hourly / 4 weekly / 6 monthly with prune; the secret store and encrypted release keystore travel inside every encrypted snapshot.
- Daily verified `git bundle --all` of the deployed staging checkout into the same restic repository.
- `drpargal-backup.timer` and `drpargal-gitbundle.timer` with `Persistent=true`; `drpargal-backup-age` exposes the 7-hour staleness signal for Increment 9 alerting.
- `restore-drill.sh`: forced backup, restore into a scratch database, per-table row counts and content checksums, RLS policy parity, `restic check` and `--read-data`, a corrupted-dump negative test, and a 4-hour RTO receipt.
- `scripts/backup-guard.sh` wired into `pnpm check` and the CI `verify` job; `scripts/verify-state.sh` now reports the real staging tag, commit, receipt health, unit state, loopback health, and last backup age instead of the stale Phase 0 line.
- Evidence: `docs/verification/INCREMENT-8.md`; ADR-0020.

### Added — Phase 1 Increment 7 (2026-12-10, merged as `4d1fe3a` via PR #20)

- Staging stack `drpargal-stg`: Caddy, API, worker, and PostgreSQL on Compose with ADR-0003 caps; one loopback-published port `127.0.0.1:18080`; internal data network; digest-pinned base images.
- Deploy from an annotated tag into `/srv/drpargal/staging` with a receipt (tag, commit, image IDs, health); rollback to the previous tag with its own receipt.
- Dedicated Cloudflare Tunnel `drpargal-stg-ingress` and Access application for `staging.ahmedsaleh.pro`, created before DNS; owner one-time-PIN policy only; temporary smoke token revoked after the run.
- `/health/ready` as a bounded database probe, separate from liveness; security headers; exact-origin CORS; trusted proxy CIDR for `CF-Connecting-IP`.
- Worker runtime loop; container bind exception limited to an unpublished container network; staging guard in CI.
- Evidence: 22/22 HTTPS smoke through the tunnel; live 200 / ready 503 with Postgres stopped and 200/200 after recovery; unit stop/start in 18 s; rollback `.4` → `.3`; 186 tests / 24 files.
- ADR-0019 (staging environment, deployment, and ingress); graphify impact and archify diagram receipts.

### Added — Phase 1 Increment 5 (2026-12-10, merged as `4608385` via PR #18)

- Migration `0004`: `entitlement_events.seq` as `bigint GENERATED ALWAYS AS IDENTITY` (database-assigned total order), a `(user_id, course_id, seq desc)` index, an idempotency-key length check, and the `entitlement_access` view rebuilt on `seq desc`.
- `app.append_entitlement(...)`: the only cross-subject ledger write path; `SECURITY DEFINER`, path-pinned, granted to `dpa_app` only; the admin gate is the `WHERE` clause of the inserting statement, and the audit row is written in the same transaction.
- Admin grant/revoke over HTTP (`POST /v1/admin/entitlements`) with admin bearer role re-read from the database, session-bound CSRF, a required `Idempotency-Key`, `201` on creation and `200` on replay; contract regenerated (OpenAPI sha256 `99599e07…`, client `96b79f4b…`).
- Student entitlement reads (`GET /v1/entitlements`, `GET /v1/entitlements/{courseId}`) with RLS-scoped derived access and opaque keyset pagination.
- `packages/core` reference derivation (`deriveEntitlement`) and `packages/db` reconciliation CLI (`db:reconcile`) with six named checks over raw events versus the view.
- Evidence: 50 same-key requests → one creation, 49 replays, one event, one audit row; 50-connection direct race → one insert; 50 distinct keys → 50 unique `seq`; 149 tests / 18 files.
- ADR-0018 (entitlement derivation, ledger ordering, audited admin append path); ADR-0015 amended under owner ratification to record the four pre-auth seams honestly.
- Money discipline recorded in spec 0004: integer piastres, server-computed amounts, payment spec remains scheduled.

### Added — Phase 1 Increment 4 (2026-12-10, merged as `f506570` via PR #15)

- Auth tables in migration `0003`: `auth_sessions` (device-bound, rotation, reuse detection), `auth_tokens` (verification codes and reset tokens, hashed), `idempotency_records`, `rate_limit_buckets` (GCRA state); RLS on both user-subject tables; four narrow `SECURITY DEFINER` pre-auth seams.
- Argon2id passwords at m=19 MiB / t=2 / p=1 over a bounded worker pool that rejects with `429` when saturated; every hash records its parameters.
- EdDSA access tokens with `kid`, a JWKS endpoint, a 24-hour rotation overlap, and a 60-second skew bound; refresh tokens are opaque, device-bound, single-use, and reuse revokes the family.
- Non-enumerating register/verify/resend/reset with a dummy Argon2id verification for unknown accounts; measured timing delta 0.6 ms median / 0.9 ms p95 over 30 samples per case.
- GCRA rate limiting on PostgreSQL with three dimensions (account, client, IP), `429` + `Retry-After`, two-layer global caps, and eleven rejection reason codes in structured logs.
- Breached-password rejection by k-anonymity range check at register and reset, failing open with an alert when the range API is unavailable.
- Transactional email: the request path only enqueues; the worker drains with exponential backoff plus jitter and a dead-letter transition.
- Admin login with mandatory TOTP, `__Host-dpa_admin` cookie flags, and a double-submit CSRF token bound to the session.
- ADR-0017 (rate limiting, store choice, login-abuse resistance) with measured PostgreSQL counter throughput versus the Argon2id pool ceiling.

### Added — Phase 1 Increment 3 (2026-12-10, merged as `35fdcb9` via PR #11)

- PostgreSQL 18.7 schema: 14 tables (users, consent, guardian seam, entitlement ledger, orders, payment events, playback, outbox, audit, app config/releases, courses, consent policies) plus the `entitlement_access` derived view; no birth-date column.
- Four least-privilege roles (`dpa_owner`, `dpa_migrator`, `dpa_app`, `dpa_readonly`), idempotent bootstrap, and explicit per-table grants.
- Row-level security with default deny on every user-subject table; per-operation policies; denial matrix proving user A cannot read, insert as, update, or delete user B.
- Append-only entitlement ledger enforced by grants and a trigger; app role INSERT/SELECT only.
- Forward-only Drizzle migrations (drizzle-kit 0.31.11) applied by a separate job; apply-from-zero and idempotent re-run proven.
- Transactional outbox table and `claim_outbox` (`FOR UPDATE SKIP LOCKED`), dead-letter runbook with owner and replay procedure.
- Five hot queries verified with `EXPLAIN (ANALYZE, BUFFERS)` and index usage.
- CI: database bootstrap, migrations, re-run, integration tests; Trivy CycloneDX SBOM artifact with sha256 digest.
- ADR-0014 (auth model: EdDSA, `kid`, JWKS rotation, roles outside the token, device-bound refresh, 60-second skew, admin cookie flags), ADR-0015 (RLS defense in depth), ADR-0016 (roles and migration pipeline).
- Full-history secret scan (gitleaks 8.30.1, 27 commits, no leaks) and filename audit.

### Added — Phase 1 Increment 2 (2026-12-10)

- `packages/contracts`: Zod schemas and operation descriptors for auth, consent, app config/version gate, entitlement reads, admin auth, and health; strict unknown-field rejection; closed error envelope with `messageKey` and validation issue codes.
- Non-enumerating auth contract: register, email resend, and password-reset request always return `202 { "status": "accepted" }`; login is generic; `EMAIL_TAKEN` removed.
- Password reset separated from email verification: 6-digit verification code vs long single-use hashed reset token.
- Every POST accepts `Idempotency-Key` and documents `IDEMPOTENCY_CONFLICT`; every body operation states `x-max-body-bytes`; entitlement list is paginated (`limit` 1–100, `cursor`, `nextCursor`).
- OpenAPI 3.1.0 snapshot (`packages/contracts/openapi.v1.json`) and generated TypeScript client (`@dr-pargal/contracts/client`) with CI drift enforcement.
- `tools/contracts-gen`: generator, snapshot/check commands, artifact and i18n coverage tests.
- `packages/i18n`: complete `error.*` and `validation.*` catalogs in Arabic and English; update copy keys.
- Supply-chain gates: 24-hour minimum release age, no-downgrade trust policy, exotic sub-dependency block, Dependabot cooldown.
- Guard: repository-wide no-birth-date assertion over code and contract artifacts.
- Sequencing ruling: backend-first order; admin dashboard after the owner-approved design phase D1.
- Backend requirements document (`docs/specs/0004-backend-requirements.md`) with implemented/scheduled/deferred/rejected statuses.

### Added — Phase 0 (2026-12-10)

- Public repository `dr-pargal-academy` with branch ruleset, secret scanning, code scanning, Dependabot, and pinned Actions.
- Project law (`AGENTS.md`), state file (`docs/STATE.md`), ten ADRs (0001–0010), product specs for the update system and rights/privacy/consent.
- Verification template, cold-start runbook, legal drafts and counsel questions, signing-key custody document.
- Naming guard, docs check, evidence script, state verification script.
- R2 buckets `dpa-sources`, `dpa-media`, `dpa-artifacts`, `dpa-backup`.
