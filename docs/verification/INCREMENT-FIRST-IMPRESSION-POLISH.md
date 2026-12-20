# First-impression polish + internal release 2

**Date:** 2026-12-20 (Africa/Cairo; UTC evening 2026-12-19/20)
**Assignment:** owner 2026-12-20 first-impression polish increment, tasks 1–9, ending with internal release 2.
**Starting `main`:** `10d0a22c195a49a0808a532bc8dfccec2e4845d0` (internal release 1).
**Ending `main`:** `fe6ebc4c09571154550499bb923ff683281e0378`.
**Staging:** `staging-2026.12.20.2` → `fe6ebc4`; receipt
`/srv/drpargal/staging/receipts/20261220T012318Z-staging-2026.12.20.2.json`; health live/ready 200.
**ADR:** [0039](../adr/0039-first-impression-polish.md).

## 1. Partner checkpoint (recorded before the first write)

| Task | Position and evidence | Delivered |
|---|---|---|
| 1 Icon | Agreed; proven adaptive foreground cream `(255,255,246)` on `adaptiveIcon.backgroundColor = dashboardTokens.light.bg` `#F7F4ED`; legacy icon was green/cream. | Brand-panel `#0F4A3D` background + cream `#FFF8E9` arch, 57% safe-zone foreground (old 56% arch height put corners outside 66dp circle), separate monochrome layer, generator `tools/assets/generate-mobile-icons.py`; arch contrast 9.61:1, panel/light 9.25:1, arch/dark 17.88:1. PR #93 (`45911f3`). |
| 2 Launch | Agreed; proposed ≤500 ms draw/settle, 200 ms fade, readiness never waits, static hold on slow boot, reduced-motion static frame. | `launch-motion.ts` / `LaunchScreen.tsx`: outer 380 ms, inner delay 120 ms/300 ms, name delay 240 ms/240 ms, settled 490 ms, fade 200 ms (120 ms reduced); native splash light/dark matched (imageWidth 140 = 112dp mark). PR #94 (`5860157`). |
| 3 System theme | Agreed; `system` default via live `useColorScheme`, manual light/dark persist; v1 stored mode preserved as manual because v1 could not distinguish default from choice. | `theme-choice.ts`, `dpa.prefs.v2` migration, Account System/Light/Dark, header manual toggle with accessible state label. PR #95 (`927a047`). |
| 4 Phone language | Agreed; RN `I18nManager.getConstants().localeIdentifier` (Intl fallback), no new dependency; ar→ar, en→en, unsupported→Arabic-first default; manual choice wins. | `device-locale.ts`; fresh install locale null; theme change keeps automatic language. PR #96 (`72bdeb5`). |
| 5 Welcome | Agreed; one centred block, symmetric reserves for true screen centre, rights line pinned bottom. | `WelcomeScreen` custom layout; measured heading above midline and buttons below; legal pinned; developer credit above rights. PR #97 (`ba00413`). |
| 6 Wordmark/top row | **Objection:** Arabic letter-spacing breaks cursive joins and foundation typography pins Arabic tracking 0. Alternative: Latin 0.08em tracking; Arabic 0 tracking with weight/size hierarchy. | Two-line exact wording keys; arch beside both lines; shared `BrandTopRow` nowrap, 48dp controls; fixed-size logo wordmark; 320dp/font-1.3 proof. PR #98 (`0b75346`). |
| 7 Trial account | Agreed, with constraint: ledger is append-only so `remove` disables/revokes/archives; no hard delete without bypassing trigger. | `infra/scripts/seed-staging-trial.py`; seed → login 200, 3 courses (2 trial owned), 3 available lessons, 2 entitlements; remove → disabled/0 access; re-seed → active/2. PR #99 (`90b7a22`). |
| 8 Developer credit | Agreed; wording separate from academy copyright: `Designed & engineered by Ahmed` / `تصميم وهندسة: أحمد`. | Main PR #100 (`fb1aaa0`), site PR #37 (`00c5ba6`, deployed 01:16Z). |
| 9 Release 2 | Agreed; version 1.0.1/2, one Phase-0 signed artifact in three places, truthful gate, install-over instructions. | PR #101 (`fe6ebc4`); build/sign/publication evidence below. |

## 2. Code merged (all PRs four checks green on final head)

| PR | Result | Merge |
|---|---|---|
| #93 icon contrast | verify, security, analyze (actions), CodeQL | `45911f3` |
| #94 launch motion | green | `5860157` |
| #95 system theme | green | `927a047` |
| #96 language detection | green | `72bdeb5` |
| #97 welcome composition | green | `ba00413` |
| #98 two-line wordmark | green after dropping unused binding | `0b75346` |
| #99 staging trial | green after rerun of known load-sensitive timing test (KI-25) | `90b7a22` |
| #100 developer credit | green | `fb1aaa0` |
| #101 version bump | green after rerun of limiter/timing tests | `fe6ebc4` |
| site #37 credit | integration, SAST, image green; static/mobile fail only pre-existing dependency audit (unchanged) | `00c5ba6` |

## 3. Final suite

`TURBO_FORCE=true DPA_TEST_ADMIN_URL=postgres://dpa@127.0.0.1:55432/postgres pnpm check` → exit 0,
20/20 tasks, cached 0, **725 tests / 99 files** (baseline 693/91 → **+32 tests / +8 files**:
mobile 184→216 (+32), files 34→42 (+8); all other packages unchanged). Guards, contracts, build,
boundaries, typecheck, lint green.

## 4. Staging deployment and trial account

- Tag `staging-2026.12.20.2` → `fe6ebc4`; deploy exit 0; health live 200/ready 200; `verify-state: PASS`;
  dashboard 302 unauthenticated, staging 302; trial account persists after deploy.
- Trial seed (staging only, `[SYNTHETIC TRIAL]` marker, email `trial.student@demo.invalid`): two
  published courses, five published lessons, two active plans (90-day, lifetime), verified email,
  two consent records, two active entitlements via `app.append_entitlement`. Credentials are
  reported to the owner through the chat report only and are not stored in this repository or any
  tracked file. Verified live: login 200, `/v1/courses` 3 published (2 trial owned), detail 3
  available lessons, `/v1/entitlements` 2 (90 days / lifetime). Remove/seed cycle tested; probe
  sessions deleted (0).
- Staging counts after seed: users 16, courses 5, lessons 14, plans 6, entitlement_events 27,
  audit_log 116, consent_records 2, auth_sessions 0.

## 5. Release 2 evidence

- Version `1.0.1` / versionCode 2; arm64-v8a only; `pro.ahmedsaleh.drpargal`.
- Build wrapper decrypted Phase-0 keystore ephemerally (fingerprint `B0:42:FD:…:89:01` verified;
  removed in `finally`); `build-release.sh arm64-v8a` BUILD SUCCESSFUL 2m36s.
- Artifact: `/srv/drpargal/releases/dr-pargal-academy-1.0.1.apk`, **25,925,432 bytes**, SHA-256
  **`0647cc16813dff1004e141d27ab2e9d3fe3c5c29895d750325fcc675328a90a3`**.
- `apksigner verify --print-certs`: v2 true, cert SHA-256
  `b042fdddd202e71fbb8dda96add3f995b60684cf20f9b14fcf6ba1bbafdb8901` = Phase-0.
- `aapt2 dump badging`: versionCode 2 / versionName 1.0.1, native-code arm64-v8a; permissions
  INTERNET + `pro.ahmedsaleh.drpargal.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` only.
- Three-way identical: server file, GitHub prerelease `v1.0.1-internal.2` asset (downloaded
  `0647cc16…`, 25,925,432 B), and `https://pargal.ahmedsaleh.pro/downloads/dr-pargal-academy-1.0.1.apk`
  (downloaded `0647cc16…`). Site media copy and site `app.app_releases` row inserted; site
  `/v1/releases?packageId=pro.ahmedsaleh.drpargal` returns v2 first with matching sha/size/cert.
- Staging `app_releases` row id `01a29111-d794-75f3-bf4e-ae106bf13d91` (v2, min 1, essential
  false, release notes URL set). Live gate: v1 → latest 2 / 1.0.1, updateAvailable true,
  updateRequired false, exact apkUrl/sha; v2 → updateAvailable false.
- Install-over proof on emulator: existing Phase-0 x86_64 release 1.0.0 (versionCode 1) accepted
  `adb install -r` of Phase-0 x86_64 1.0.1 proof → Success, versionCode 2, same cert. Physical
  POCO phone install is owner action (reverse bridge 127.0.0.1:2222 not listening).

## 6. Receipts

- `apps/mobile/receipts/screens/` — 94 shots, `manifest.json` 21 screens: matrix 84 (all 21
  screens × ar/en × light/dark; 13 changed/new recaptured: launch, welcome, signin,
  register-closed, register, verify, forgot-request, forgot-token, consent-gate, device-limit,
  device-manage, session-expired, account; 8 unchanged kept) + 10 extra (`account-credit` ×4
  showing version 1.0.1 + credit; 320dp/font-1.3 `welcome`/`signin` ar/en + `home` ar/en).
- `apps/mobile/receipts/launch-motion/` — four frames from an emulator screenrecord: arch
  drawing, arch complete, name settled, cross-fade to welcome.
- `apps/mobile/receipts/icon-proof/` — light/dark wallpaper proof sheets (192/96/48px + circle
  and squircle adaptive masks) and emulator launcher drawer light/dark screenshots.
- `apps/admin/receipts/credit/` — dashboard ar/en × light/dark screenshots + JSON (credit text
  exact, 20px above sidebar bottom).
- `receipts/credit/` in the brand-site repository — live site download page footer ar/en × light/dark
  screenshots + JSON.
- Emulator checks: welcome block bounds [44,356][1036,1984] centre 1170 = screen centre; heading
  982–1121 above midline, buttons 1293–1590 below; top row single line; 320dp/font-1.3 top row
  fits without wrapping or clipping; title/wordmark exact adopted wording; launch dark screens
  distinct per locale.

## 7. Not verified

- Physical POCO X3 GT install of 1.0.1 over 1.0.0, real home-screen icon appearance, real device
  launch motion, live system-theme change, phone-language first launch, trial sign-in on the
  phone, and dashboard/site credit on the phone — all owner device checks; only emulator proof.
- Dashboard/site receipts were captured locally/against live site; site receipt images are not
  committed to the separate site repository yet (they are in its working tree).
- Strix static review remains unavailable (known KI-01); deterministic gates (gitleaks, Semgrep,
  SBOM, CodeQL) green per PR.
- Semgrep pre-existing GCM tag-length findings in unchanged files remain open.
