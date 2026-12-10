# ADR-0004: Storage and playback protection

**Status:** Accepted — owner ruling + method recommendation, 2026-12-10
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

The platform must deliver protected lecture video to a small Android audience, starting inside R2's 10 GB free tier. Presigned segment URLs as the whole protection design were rejected in the prior review: they expire mid-playback, are bearer-shareable, and prevent CDN caching. Cloudflare's free CDN may not serve video hosted outside a Cloudflare paid service.

## Decision

- **Cloudflare R2** buckets: `dpa-sources` (private masters), `dpa-media` (public ciphertext), `dpa-artifacts` (APK), `dpa-backup` (private backups).
- HLS segments are **AES-128 encrypted** at rest in `dpa-media` at unguessable, immutable paths. The ciphertext is safe to cache publicly.
- The **manifest is generated per playback session** by the API. It contains absolute segment URLs on `media.ahmedsaleh.pro` and a key URI on `app.ahmedsaleh.pro`.
- The **key is delivered by the API** only after entitlement, device, lease, and token checks. 16 bytes, `Cache-Control: no-store`.
- A playback session has an opaque 2-hour token, a 90-second heartbeat lease, and a concurrent-session limit.
- Client protections: visible per-user watermark, `FLAG_SECURE` on the player screen, device binding, audit trail.
- The design is **deterrence, not DRM**. A determined entitled user can capture the key and the stream. Widevine/FairPlay are deferred.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Short-lived presigned segment URLs as the whole protection | Expiry breaks long videos, URLs are shareable, no CDN cache |
| Serve video from the host through Cloudflare's free CDN | Cloudflare's terms restrict video not hosted by a paid Cloudflare service |
| Public unencrypted HLS | No access control beyond URL secrecy |
| DRM in v1 | License server cost and native SDK integration; not justified before revenue |

## Consequences

- Bulk egress stays off the 8 vCPU host; R2 egress is free.
- The API must be available to start playback and fetch keys; segments can continue from cache if the API blips.
- Key rotation is a repackage of one rendition, not a re-encryption of the catalog.
- A leaked key compromises one rendition until rotation.

## Evidence

- R2 buckets created and S3 credentials verified, 2026-12-10.
- AES-128 HLS observed in `expo-video` 58.0.14 on an API 34 emulator (prior session record, 2026-11-12).
- R2 pricing: $0.015/GB-month, 10 GB free, egress free.
