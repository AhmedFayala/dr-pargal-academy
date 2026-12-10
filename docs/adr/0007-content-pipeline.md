# ADR-0007: Content pipeline and delivery ladder

**Status:** Accepted — owner ruling + method recommendation, 2026-12-10
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

Lectures are usually under 30 minutes and 1080p, but the system must accept up to 5 hours and sources above 1080p. The ladder never exceeds source resolution. Transcoding must not run on the API path.

## Decision

- Admin uploads masters directly to R2 via S3 multipart presigned URLs; the API never proxies the bytes.
- The worker probes with `ffprobe`, validates duration/resolution/codec, and selects a source-aware ladder.
- H.264/AAC, 6-second segments, forced keyframes every 6 seconds, `-hls_playlist_type vod`, independent segments, AES-128.
- Rungs: 360p/0.6, 480p/1.2, 720p/2.5, 1080p/4.5, 1440p/8.0, 2160p/14.0 Mbps video + 128 kbps audio; only rungs at or below source height.
- One transcode job at a time; worker capped at 3.5 CPU/4 GB; `cpu_shares: 256`.
- Preflight estimates output bytes; refuses when estimated scratch exceeds the bounded volume. 5-hour 4K is a capacity-gated case requiring a larger worker or off-host job.
- Uploads and renditions are idempotent by `videoId` + rung; retries do not duplicate objects.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| 4K by default | Multiplies storage and time for phone viewing |
| Transcode in the API process | Starves interactive traffic |
| Presigned segments as the protection | See ADR-0004 |
| HEVC/AV1 in v1 | Compatibility and ABR complexity; H.264 is universal |

## Consequences

- Launch catalog (~20 × 30 min) is ~42 GB of renditions; R2 free tier plus a small overage.
- A 5-hour 4K master may require a dedicated worker; the product supports the format, the host may not.
- K2 measures wall time, RSS, quality, and text legibility before the ladder is frozen.

## Evidence

- Proposal §2.5, §3.3.
- ffmpeg 8.0.1 with libx264/x265/svt-av1 verified on host.
