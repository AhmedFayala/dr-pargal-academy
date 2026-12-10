# Glossary

| Term | Meaning |
|---|---|
| Entitlement | The derived right of a user to access a course, computed from append-only events |
| Grant / revoke / refund / chargeback | Entitlement event types |
| Rendition | One encoded resolution/bitrate output of a video |
| Ladder | The set of renditions produced from a source, never exceeding source height |
| Manifest | The HLS playlist generated per playback session |
| Key | The 16-byte AES-128 key for one rendition |
| Lease | A 90-second playback session heartbeat that limits concurrent streams |
| Essential update | A server-mandated version floor that blocks the app until updated |
| Normal update | An optional update prompt with Update/Later |
| R2 | Cloudflare object storage (S3-compatible) |
| pg-boss | Postgres-backed job queue used for probe/transcode/email jobs |
| ADV | Android developer verification |
