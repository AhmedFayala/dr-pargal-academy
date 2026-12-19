# Spec 0015 — First internal release (student app, synthetic staging data)

**Status:** Approved by owner assignment 2026-12-20 (internal release only).
**Related:** ADR-0038, ADR-0008, ADR-0019, ADR-0029, spec 0014.

## Scope

One internal release of the student Android app (`pro.ahmedsaleh.drpargal`) installable on the
owner's phone from the public brand site, backed by staging data only. Out of scope: player,
playback, payment, downloads, push, small-update mechanism, production launch, real student data,
dashboard gate changes.

## Acceptance criteria

| # | Criterion | Check |
|---|---|---|
| R1 | Dedicated staging API hostname `staging-api.ahmedsaleh.pro` serves the API over HTTPS without a browser Access gate. | Unauthenticated `GET /health/live` and `GET /v1/consent/requirements` answer 200 from the edge; no Access redirect. |
| R2 | The app hostname serves only the API: no dashboard HTML/static, no admin API. | `/` and `/assets/*` answer 404; `/v1/admin`, `/v1/admin/*`, encoded/case/dot-segment variants are refused (Caddy 404 or API 403 `GATE_REQUIRED`); loopback with the app Host header behaves the same. |
| R3 | The dashboard and staging gates stay exactly as they are. | `dashboard.ahmedsaleh.pro` and `staging.ahmedsaleh.pro` unauthenticated requests answer 302 to Cloudflare Access; Access app IDs, one-policy/one-include shapes, preflight flags unchanged; no service tokens added. |
| R4 | Consent requirements contract is truthful for the empty state and server-validated. | Schema accepts `{items:[]}` and rejects malformed items/extra fields; API answers 200 with schema-valid empty list when no policy exists and parses its own response; mobile uses the published schema (no lenient schema). |
| R5 | Create-account opens truthfully against staging. | Staging carries the clearly synthetic `2026-12-20-v1` terms+privacy policy; `GET /v1/consent/requirements` returns it; app-config `consent` mirrors it; the app form opens with the version label and registration succeeds. |
| R6 | Release build is signed by the Phase-0 key, arm64-v8a, small, with staging API embedded. | `apksigner verify --print-certs` SHA-256 equals `B0:42:FD:DD:D2:02:E7:1F:BB:8D:DA:96:AD:D3:F9:95:B6:06:84:CF:20:F9:B1:4F:CF:6B:A1:BB:AF:DB:89:01`; `aapt2 dump badging` shows package `pro.ahmedsaleh.drpargal`, `versionCode 1`, `versionName 1.0.0`, native-code `arm64-v8a`; merged release manifest permissions are INTERNET + AndroidX self-defined only and no cleartext; build embeds `https://staging-api.ahmedsaleh.pro`; size and SHA-256 reported. |
| R7 | One identical file in three places. | `/srv/drpargal/releases/<file>`, GitHub prerelease asset, and `https://pargal.ahmedsaleh.pro/downloads/<file>` all hash to the one recorded SHA-256. |
| R8 | Update gate tells the truth. | `GET /v1/app/config?versionCode=1&platform=android` returns latest/min 1, `essential false`, `updateRequired false`, `updateAvailable false`, exact `apkUrl` and `sha256`; `app_releases` has the active row. |
| R9 | Download site serves the exact file. | The site download page/manifest points at `pro.ahmedsaleh.drpargal` and the new file; the exact bytes are downloadable with 200 and package mime type; legacy package rows remain. |
| R10 | Installed-path proof without the owner's phone. | Release-signed x86_64 proof build installs on the emulator and reaches staging through the new hostname; a synthetic account registers, verifies, and reaches the shell; synthetic account rows are cleaned to zero after the probe. |
| R11 | Existing gates green and counts reconciled. | Forced `TURBO_FORCE=true pnpm check` exits 0 with cached 0; test/file totals reconciled against baseline 686/89; typecheck, lint, boundaries, guards, docs-check, naming, staging-guard green; PR checks green on final head; staging deployed from an annotated tag with receipt. |
| R12 | Signing custody preserved. | Original `.p12.enc` and `signing.env` hashes/modes unchanged; no secret in git/logs/chat/reports; ephemeral decrypted copy removed; release record updated with fingerprint and first signed release. |

## Install instructions (owner phone)

1. Open `https://pargal.ahmedsaleh.pro` (or the direct `/downloads/<file>` URL) in the phone
   browser and download the APK; verify its SHA-256 matches the published value if the browser
   shows it.
2. Because the APK comes from a browser rather than Google Play, Android asks to allow installs
   from this source: **Settings → Apps → Special app access → Install unknown apps → browser**,
   enable it for the browser used, then return and tap **Install**.
3. Open **Dr. Pargal Academy**; the app boots against `https://staging-api.ahmedsaleh.pro`,
   shows the synthetic terms version `2026-12-20-v1`, and create-account opens.
4. Anything only the phone can confirm (real install flow, OEM behavior, font scale, motion) is
   listed in the verification record's "not verified" section.
