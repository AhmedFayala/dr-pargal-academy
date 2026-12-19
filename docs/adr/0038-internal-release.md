# ADR-0038: First internal release — ungated staging API hostname, truthful consent-requirements contract, controlled-host release signing, and three-way identical publication

**Status:** Accepted — owner assignment 2026-12-20 (first internal release; synthetic data only)
**Date:** 2026-12-20
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

The student app shell (A1, PR #90, `main` `6c74eb0`) is complete and hardened, but no release
APK has ever been built or signed, and three blockers stand between the shell and an installable
internal release:

- **Consent contract drift.** The published `ConsentRequirementsResponse` schema requires
  `items` to have at least one entry (`packages/contracts/src/consent.ts:37-39`), while the
  staging API answers `{"items":[]}` when no `consent_policies` row is published and returns the
  body without parsing it. The mobile client carries a lenient schema that accepts the empty
  list, masking the server contract violation (`apps/mobile/src/api/client.ts:101-108`). With no
  published policy, create-account stays closed, so registration can never be exercised
  truthfully.
- **No safe app door to staging.** Both live hostnames (`staging.ahmedsaleh.pro`,
  `dashboard.ahmedsaleh.pro`) sit behind Cloudflare Access single-owner OTP applications
  (`ec6539a1…`, `91500ada…`). A native HTTP client cannot complete a browser Access flow, and
  adding an anonymous policy to the staging application would weaken the dashboard/staging gate.
- **Release signing and publication are undefined.** The generated `android/app/build.gradle`
  keeps Expo's template `release { signingConfig signingConfigs.debug }`; the Phase-0 RSA-4096
  keystore is encrypted at `/etc/dr-pargal/keys/drpargal-release.p12.enc`; the `app_releases`
  table has zero rows; the public brand site's download page is still pointed at the legacy
  `pro.drbergel.academy` package.

## Decision

1. **Dedicated staging API hostname.** Add `staging-api.ahmedsaleh.pro` as a proxied CNAME to the
   existing project tunnel `drpargal-stg-ingress` (`23306e9b…`) with **no Cloudflare Access
   application**. At the origin, `infra/compose/Caddyfile` gets a dedicated host block that
   exposes only `/v1/*` and `/health/*` to the API, returns 404 for `/v1/admin`,
   `/v1/admin/*` and every other path, and never mounts `/srv/admin`. The existing staging and
   dashboard Access applications, policies, IdP settings, and gateway hostnames stay unchanged.
   `infra/scripts/provision-staging-ingress.py` writes the third ingress rule and DNS record,
   refuses to proceed if any Access application fronts the app hostname (or a path beneath it),
   and still creates/validates Access before DNS for the gated hostnames. `scripts/staging-guard.sh`
   pins the route, the admin denial, and the path allowlist. Auth, rate limits, CORS, and the
   API's in-process Cloudflare Access JWT gate on `/v1/admin/*` are unchanged.
2. **Truthful empty-state consent contract.** `ConsentRequirementsResponseSchema.items` loses
   `.min(1)` and keeps `.max(10)`: an empty list is the truthful answer when no policy is
   published, and registration remains closed with its existing explanatory state. The API route
   parses its own response through the schema so future drift is a 500 at the server instead of
   a contract violation for every client. The mobile client drops
   `ConsentRequirementsLenientSchema` and parses the published contract schema directly. On
   staging only, `infra/scripts/seed-staging-consent.py` seeds a **clearly marked synthetic**
   `terms`+`privacy` pair (`version 2026-12-20-v1`, Arabic canonical locale, SHA-256 of literal
   `[SYNTHETIC STAGING POLICY — NOT LEGAL TEXT — INTERNAL RELEASE 2026-12-20-v1]` bodies) so
   create-account opens and records truthful consent during the internal release; `GET
   /v1/app/config` mirrors the same policy through its nullable `consent` field. This is staging
   data, not a migration, and is never promoted to production.
3. **Controlled-host release signing.** A tracked Expo config plugin
   (`apps/mobile/plugins/with-release-signing.js`) rewrites the generated release signing config
   to a dedicated `signingConfigs.release` that reads `DPA_RELEASE_KEYSTORE_PATH`,
   `DPA_RELEASE_KEYSTORE_PASSWORD`, `DPA_RELEASE_KEY_ALIAS` (`drpargal`), `DPA_RELEASE_KEY_PASSWORD`,
   and `DPA_RELEASE_KEYSTORE_TYPE` (`PKCS12`) from the build process environment, and throws at
   configuration time for any task whose name contains `release` when the required variables are
   absent. No debug-key fallback exists for release. The plugin also sets bundle compression,
   resource shrinking, and R8 minify flags. `apps/mobile/scripts/build-release.sh` refuses to run
   under CI, requires an `https://` API base URL and the signing environment, runs
   `expo prebuild`, and builds a single-ABI release APK. No secret, keystore, or passphrase enters
   the repository, CI, argv, or logs. The Phase-0 keystore is decrypted to an ephemeral
   0700/0600 scratch file only for the build and removed afterwards; the encrypted keystore,
   passphrase file, and public fingerprint record are untouched.
4. **Version and build identity.** The internal release is `versionName 1.0.0`, `versionCode 1`,
   application ID `pro.ahmedsaleh.drpargal`, built for `arm64-v8a` (the owner phone class), with
   `EXPO_PUBLIC_API_BASE_URL=https://staging-api.ahmedsaleh.pro` embedded at build time. The
   published artifact is verified with `apksigner verify --print-certs` against the Phase-0
   certificate SHA-256 `B0:42:FD:DD:D2:02:E7:1F:BB:8D:DA:96:AD:D3:F9:95:B6:06:84:CF:20:F9:B1:4F:CF:6B:A1:BB:AF:DB:89:01`.
   A separate non-published `x86_64` release-signed variant from identical source and signing
   configuration is used only for emulator installed-path proof.
5. **One artifact, three identical copies.** The APK is built and signed once on `myai`, copied
   byte-for-byte to `/srv/drpargal/releases/`, uploaded as a GitHub **prerelease** asset, and
   placed in the brand site's downloads origin (`pargal.ahmedsaleh.pro/downloads/<file>`). Each
   destination is re-hashed (local file, downloaded GitHub asset, HTTP GET body) and all three
   must equal the single recorded SHA-256.
6. **Release table truth.** `infra/scripts/register-app-release.py` upserts the active
   `app_releases` row (`platform android`, `version_code 1`, `version_name 1.0.0`,
   `min_supported_version_code 1`, `essential false`, `apk_url https://pargal.ahmedsaleh.pro/downloads/<file>`,
   `apk_sha256 <the single hash>`, `release_notes_url NULL`) so `GET /v1/app/config` reports the
   installed release truthfully. The legacy brand site is updated minimally so its download page
   displays the new package (`pro.ahmedsaleh.drpargal`) and serves the same file while legacy
   `pro.drbergel.academy` rows remain for the old app's own update queries.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Add an anonymous Access policy to `staging.ahmedsaleh.pro` | Weakens the gate on the API and dashboard surface; an anonymously reachable Access app also exposes every path on it. |
| Bypass Access by path on the staging hostname | Path matching and encoded-separator variants are a known Access bypass class; a host-only gate with a path exemption is fragile. |
| Ship a Cloudflare service token in the app | A static secret in a distributed APK is extractable; it would also authorize the whole staging hostname. |
| Keep `min(1)` and return 404 when no policy exists | Conflates “no policy published” with a missing resource/transport error and breaks the AppConfig mirror; the list endpoint has a truthful empty state. |
| Keep the lenient client schema | Masks a server contract violation instead of failing it at the server; the contract must be the single source on both sides. |
| Publish real legal consent text | No counsel-ratified text exists; inventing legal copy is out of authority. The staging placeholder is explicitly marked synthetic. |
| Universal APK | Larger file for ABIs the owner phone never uses; single-ABI arm64-v8a is the smaller truthful artifact. |
| Keep the debug signing fallback for convenience | An APK signed with the public debug key is forgeable and cannot update a release-signed install. Fail closed. |
| Sign in CI | Owner ruling and ADR-0008 forbid release signing in CI; secrets belong only to the controlled host. |
| Build separately for GitHub and the site | Separate builds can differ in bytes; one build copied three ways is the only way one SHA-256 proves identity. |
| Publish the x86_64 emulator variant | It exists only for installed-path proof; publishing a second artifact would confuse the release truth. |

## Consequences

- A new public-by-URL hostname (`staging-api.ahmedsaleh.pro`) is exposed without a browser gate;
  it is an internal synthetic-data staging surface and must be re-evaluated before any real
  student data or production launch. Its origin route is API-only and its admin path is refused
  at Caddy and by the API Access-JWT gate.
- The OpenAPI document digest changes (the `minItems: 1` constraint is removed); the generated
  client type is unchanged.
- The config plugin and build script become part of the app's release contract; any future
  prebuild regenerates the signing config without carrying secrets in the repository.
- Staging carries a synthetic consent policy and one active release row; both are staging data
  and are recorded in the verification receipt.
- Android developer registration remains deferred by owner ruling; a later package/key change
  and full reinstall remains accepted.

## Evidence

- `packages/contracts/src/consent.ts`, `packages/contracts/src/contract.test.ts`,
  `services/api/src/auth/routes.ts`, `services/api/src/auth/consent-requirements-contract.test.ts`,
  `apps/mobile/src/api/client.ts`, `apps/mobile/src/api/client.test.ts`.
- `infra/compose/Caddyfile`, `infra/scripts/provision-staging-ingress.py`,
  `scripts/staging-guard.sh`, `docs/architecture/diagrams/internal-release-2026-12-20.md`.
- `apps/mobile/plugins/with-release-signing.js`, `apps/mobile/app.config.ts`,
  `apps/mobile/scripts/build-release.sh`, `tools/guards/src/release-signing.test.ts`.
- `infra/scripts/seed-staging-consent.py`, `infra/scripts/register-app-release.py`.
- `docs/specs/0015-internal-release.md`, `docs/verification/INCREMENT-INTERNAL-RELEASE-1.md`.
