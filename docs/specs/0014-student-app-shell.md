# Spec 0014 — student Android app shell (A1)

**Status:** implemented on `feat/a1-app-shell` (owner assignment 2026-12-19); hardened on
`fix/a1-hardening` (owner assignment 2026-12-20, ADR-0036); final review fixes on
`fix/a1-final-fixes` (owner assignment 2026-12-20, ADR-0037)
**Decision record:** `docs/adr/0035-student-app-shell-stack.md`, `docs/adr/0036-a1-hardening.md`,
`docs/adr/0037-a1-final-fix.md`
**Design contract:** owner brief 2026-12-19 (approved design package); D1 design system
`docs/design/D1-DESIGN-SYSTEM-2026-12-12.md` and `docs/design/D1-APPROVAL-2026-12-15.md` as
amended by ADR-0035 §4 (app glass addendum, opaque-first).

## 1. Requirement

Build the student Android app shell as one PR: app project under the monorepo with Android
package `pro.ahmedsaleh.drpargal`; design tokens for both themes from the dashboard system;
Arabic and English localisation with direction switching; splash/config gate with essential
update and maintenance blocking screens and a normal update sheet after entry; welcome, sign
in, create account, verify email (six cells, compact paste pill, paste-only auto-submit),
forgot password by token entry, consent gate when requirements changed; session storage with
rotating refresh bound to a stable device id and fourth-device refusal with the limited
device-management path; four-destination bottom bar (Home, Courses, My subscription, Account)
with the lowered-pocket scoop geometry and motion, opaque-first; four destinations as honest
shells. No backend change; staging untouched; direct APK; no Play Store.

## 2. Functional requirements

| # | Requirement |
|---|---|
| A1-01 | Workspace `apps/mobile` is an Expo SDK 58 app with Android package `pro.ahmedsaleh.drpargal`, versionCode 1, versionName 1.0.0; no EAS, OTA, push or Play dependency. |
| A1-02 | Theme tokens (light and dark) are consumed from `@dr-pargal/design-tokens`; no raw colour/font family in app code; geometry identical across modes. |
| A1-03 | Locale `ar` (default, RTL, Arabic-Indic numerals) and `en` (LTR, Latin numerals) switch live without restart through a root direction style; all strings come from `@dr-pargal/i18n`. |
| A1-04 | Splash reads `GET /v1/app/config?versionCode=1&platform=android`: maintenance blocks with localized message (or own fallback copy); `updateRequired` blocks with essential-update screen and Update action opening `apkUrl`; `updateAvailable` shows the Update/Later sheet only on signed-in shell/course detail after entry, never over auth/gate/consent/device screens, and Later/close dismissal persists per `latestVersionCode`; 404/network failure proceeds per spec 0001 (no gate) with cached/offline honesty; 429 respects `Retry-After`. |
| A1-05 | Welcome screen introduces the app with brand lockup/arch mark, language and theme controls, no invented content; sign-in (email + password), create account (name optional, email, password, consent acceptance when a policy exists), verify email (six cells, paste pill, strict paste grammar on both the pill and native paste/autofill with no native length cap before parsing, manual typing never auto-submits, resend with truthful errors), forgot password (request token by email, then token + new password), consent gate when the latest `terms_privacy` record differs from the published requirement, rechecked on every foreground resume; a transport-offline consent check keeps the shell usable and retries, while a non-offline consent failure fails closed to a retry/sign-out screen; every consent outcome (granted, required, offline, error, session error) clears any error overlay and lands the signed-in student on a truthful navigable route (pre-entry routes enter the shell, `consent_gate` continues only on a grant, current shell/course/gate routes stay); consent checks carry a sequence and session-identity guard so stale or cross-account results cannot apply. |
| A1-06 | Session: access token in memory, refresh token in SecureStore, `x-device-id` header on verify/refresh/device-management, single-flight rotating refresh, no retry after ambiguous refresh; device id derived from ANDROID_ID as a UUID with honest reinstall limits; sign-out clears local state and calls logout best effort; session-store reads/writes are serialized and generation-checked so a persist in flight during sign-out or account switch cannot resurrect or overwrite the stored token; a request retry after a `401` is bound to the identity that started it. |
| A1-07 | Fourth-device refusal (403 `DEVICE_LIMIT_REACHED`): explains the three-device limit, requests the emailed code, exchanges it at `/v1/auth/device-management/verify` for a scoped memory-only token, lists devices and revokes one, then returns to sign in. |
| A1-08 | Bottom bar with four destinations in logical order Home, Courses, My subscription, Account: one continuous SVG path, 72dp height, 16dp side margins, 12dp above gesture inset, 28dp radius, equal quarters, 24dp icons stroke 1.7, 11sp labels, 11dp scoop depth, scoop = quarter segment + 12dp with smooth cubic falloff and the corner clamp on the scoop path beside the 28dp corner arcs, rendered lens = quarter segment − 8dp wide × 60dp high radius 22dp (primary-soft, inside the bar, no width cap; at corner destinations it keeps segment − 8 width inside the corner arcs), active destination 5dp lower, 14×3dp bronze arch indicator, opaque with identical geometry in both themes, 320ms travel with 8dp widening and ≤2dp settle applied to lens and pocket, interruption retargeting from the current position, instant under reduced motion; absent on auth, gate, course detail, maintenance, essential update and keyboard. |
| A1-09 | Home: real greeting/name; My courses from entitlements/catalog; truthful empty states for continue watching and new lectures (no backend read). Courses: real catalog list from `GET /v1/courses` with bilingual title, access truth, expiry, loading/empty/error/offline; optional search filter over loaded pages; read-only course detail from `GET /v1/courses/{id}` without the bar (no player). My subscription: real entitlement read per active course with plan snapshot, expiry/days remaining, history from `/v1/entitlements/history`, renewal quote for the current plan only where valid (server-computed), contact guidance without invented numbers. Account: profile (name, email, locale) with PATCH /v1/auth/me, language/theme toggles, consent records, devices list + revoke, sign out, legal/support/deletion as honest unavailable states where no endpoint/text exists, app version. |
| A1-10 | Every screen designs loading, empty, error, offline and disabled states where applicable; 320dp width and font scale 1.3 hold (TextInput capped at 1.3; email/password LTR-isolated); touch targets ≥ 48dp; screen-reader labels; glass only as the opaque fallback behind the closed gate; Android hardware back follows the route table (course detail → courses, non-home tabs → home, consent gate consumes back, root surfaces background the app); the native splash is hidden on every boot outcome (fonts loaded or font error, boot failure, services ready) so every boot failure lands on a truthful retry screen; session identity writes are generation-guarded and store-ordered against stale in-flight writes/refresh; repeated Subscription history entries dedupe by composite projection key. |

## 3. Contract and data

- Consumes existing contracts only: `GET /v1/app/config`, `GET /v1/consent/requirements`,
  `POST /v1/consent/accept`, `GET /v1/consent/records`, `POST /v1/auth/register`,
  `POST /v1/auth/email/verify`, `POST /v1/auth/email/resend`, `POST /v1/auth/login`,
  `POST /v1/auth/refresh`, `POST /v1/auth/logout`, `GET /v1/auth/me`, `PATCH /v1/auth/me`,
  `POST /v1/auth/password-reset/request`, `POST /v1/auth/password-reset/confirm`,
  `POST /v1/auth/device-management/verify`, `GET /v1/devices`, `DELETE /v1/devices/{deviceId}`,
  `GET /v1/courses`, `GET /v1/courses/{id}`, `GET /v1/entitlements`,
  `GET /v1/entitlements/{courseId}`, `GET /v1/entitlements/history`,
  `GET /v1/entitlements/{courseId}/subscription-quote?planId=`.
- No contract, schema, migration, or API change. No staging write in this increment.
- Idempotency-Key is sent on every POST that declares it; a fresh key per logical attempt;
  single-use code endpoints carry none.

## 4. Security requirements

| # | Requirement |
|---|---|
| S1 | No secret, token, keystore or passphrase in git; debug APK signed by the Android debug keystore only; release key untouched. |
| S2 | Access token memory-only; refresh token SecureStore; no token or OTP logged; paste reads clipboard once in memory and never writes/logs/stores it. |
| S3 | HTTPS base URL for any non-loopback host; release builds fail closed — a production build without `EXPO_PUBLIC_API_BASE_URL` embeds `null` and refuses at boot before any API client, and a production config with non-HTTPS, loopback/emulator (including `127.0.0.0/8`, `0.0.0.0/8`, `localhost.`, `*.localhost`, `[::]`, `[::1]`, IPv4-mapped loopback) or unspecified host throws at build; the emulator receipt harness uses the local mock via loopback/emulator host with the explicit dev env; no cleartext to a public host. |
| S4 | Strict paste grammar (exactly six digits after normalisation, optional 3+3 grouping) on the paste pill and native paste/autofill input, with no native `maxLength` truncation before parsing and an in-flight guard (one request per code); manual single-character typing never auto-submits. |
| S5 | Refresh rotation is single-flight and not retried after an ambiguous transport failure; scoped device-management token is memory-only and not treated as a session. |
| S6 | `app.json` declares only `android.permission.INTERNET` and blocks the eight unused permissions merged from Expo/RN/library manifests; the release merged manifest contains only INTERNET plus the AndroidX self-defined `DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` (no OS capability); the debug merged manifest additionally carries the Expo/RN debug-template `SYSTEM_ALERT_WINDOW` dev-support permission only; no push, no clipboard write, no background service. |

## 5. Acceptance criteria

1. Unit and component tests for tokens, direction/numerals, gate states, auth flows against a
   mocked contract, scoop bar geometry/motion in both themes and languages, device id and
   refresh rotation.
2. Typecheck, lint, boundaries, UI guard, naming guard, i18n parity, full forced `pnpm check`
   green; counts reconciled against source truth (686 tests / 89 files on the 2026-12-20 final
   fix run; the original A1 baseline was 513 tests / 57 files).
3. Debug APK built; size, SHA-256, ABIs, permissions and signer certificate reported.
4. Rendered receipts of every shell screen in Arabic and English, light and dark; 320dp and
   font scale 1.3 checks; matrix JSON and hashes recorded.
5. One PR with verify, security, analyze and CodeQL green on the final head; graphify code-only
   rebuild recorded; STATE, SESSION-HANDOFF, CHANGELOG updated; staging untouched (zero
   synthetic accounts created or cleaned to zero).
