# Increment 7 verification — staging ingress and deploy

**Date:** 2026-12-10 (Africa/Cairo)
**Branch:** `feat/phase1-increment7-staging-ingress`
**Deployed tag:** `staging-2026.12.10.4` (`422b5d027e00f112061dbfa5a8db9d48336867c8`)
**Decision record:** ADR-0019
**Diagram:** `docs/architecture/diagrams/increment-7-staging-architecture.html`

## 1. What was delivered

- `drpargal-stg`: Caddy, API, worker, and PostgreSQL under Compose, with a one-shot
  `migrate` service under the `tools` profile.
- One published port: `127.0.0.1:18080` (Caddy). The API, worker, and Postgres publish nothing.
- Edge network `172.28.0.0/24` (Caddy + API, not internal, so the loopback publish binds);
  data network `172.29.0.0/24` internal (API, worker, Postgres).
- Resource caps per ADR-0003: Caddy 0.25 CPU/64 MB; API 1.0/512 MB; worker 3.5/4 GB with
  `cpu_shares: 256`; Postgres 1.5/2 GB.
- Base images digest-pinned: Node 26.12.0, Caddy 2.11.9, PostgreSQL 18.7.
- `drpargal-stg.service` and `drpargal-stg-tunnel.service`, both enabled.
- Dedicated tunnel `drpargal-stg-ingress` (`23306e9b-3000-4674-9a47-356624f9d1a7`), 4 QUIC
  connections, local config, credentials at `/etc/cloudflared/<id>.json` 0600.
- Access application `ec6539a1-7e23-4152-bb65-ca700df2f6d5` for `staging.ahmedsaleh.pro`:
  one allow policy (`Owner OTP Allow`), `options_preflight_bypass: true`; no other principal.
- API `/health/ready` plus security headers and exact-origin CORS; worker runtime loop.

## 2. Deploy from tagged commits

| Action | Tag | Commit | Image IDs (api / worker) | Health |
|---|---|---|---|---|
| deploy | `staging-2026.12.10.3` | `a56ea8d60cc9d0aefa4c63820960ba0feebc6e17` | `8f54162e…` / `a15d63ee…` | live 200, ready 200 |
| deploy | `staging-2026.12.10.4` | `422b5d027e00f112061dbfa5a8db9d48336867c8` | `9f21d8a3…` / `1afe3ad6…` | live 200, ready 200 |
| **rollback** | `staging-2026.12.10.3` (from `.4`) | `a56ea8d6…` | `3624c2f0…` / `b893f3e9…` | live 200, ready 200 |
| deploy | `staging-2026.12.10.4` (final) | `422b5d02…` | `e4dd8533…` / `8882d049…` | live 200, ready 200 |

Receipts: `/srv/drpargal/staging/receipts/20261210T213755Z-staging-2026.12.10.3.json`,
`20261210T214113Z-staging-2026.12.10.4.json`,
`20261210T214127Z-staging-2026.12.10.3.json` (rollback, `previous_tag` = `.4`),
`20261210T214143Z-staging-2026.12.10.4.json`.
The deploy script refuses a lightweight tag and records the resolved commit and image IDs.
Image IDs differ across rebuilds of the same tag (build metadata is not reproducible); the tag
and commit are the deployment identity.

## 3. Loopback listener

```
LISTEN 0 4096 127.0.0.1:18080 0.0.0.0:* users:(("docker-proxy",pid=116386,fd=8))
```

`docker port drpargal-stg-caddy-1` before the fix returned nothing; the cause was the published
port sitting on an `internal: true` network. The edge network is now non-internal and only
Caddy's loopback port is published. UFW is unchanged (`22/tcp` only); no public listener exists.

## 4. Access deny / allow

| Probe | Result |
|---|---|
| `GET https://staging.ahmedsaleh.pro/health/live` without credentials | `302` to `https://myteam-access.cloudflareaccess.com/cdn-cgi/access/login/...` |
| `OPTIONS /v1/auth/login` without credentials (CORS preflight) | `204` with the exact allow-origin and allowed headers |
| Authenticated smoke requests with a 2-hour service token | all `200`/`204` as expected |

Access application state after revocation: `policy_count: 1`, policies `["Owner OTP Allow"]`,
`options_preflight_bypass: true`, service tokens `0`. The temporary token and its `non_identity`
policy were deleted; `/etc/dr-pargal/secrets/access-smoke.env` was shredded. The owner email is
intentionally not reproduced in this repository.

## 5. HTTPS smoke suite (22/22)

Run through `https://staging.ahmedsaleh.pro` with the edge IP pinned and the temporary service
token read from the managed store (`infra/scripts/smoke-staging.sh`):
unauthenticated 302 and login redirect; authenticated liveness/readiness; 404 error envelope;
nosniff, frame denial, referrer policy, HSTS, CSP, no Caddy server header; CORS allowed origin
with credentials; foreign origin without `allow-origin`; preflight 204 with methods and echoed
headers. `22 passed, 0 failed`.

## 6. Live versus ready with the database stopped

```
baseline    live=200 ready=200
db-stopped  live=200 ready=503
recovered   live=200 ready=200
postgres_health=healthy
```

The liveness route never consulted the database; readiness recovered without restarting the API.

## 7. Restart survival

```
systemctl stop drpargal-stg.service   -> all four containers Exited (0)
systemctl start drpargal-stg.service  -> start_seconds=18, unit active
docker ps -> api healthy, caddy healthy, postgres healthy, worker running
ss -> 127.0.0.1:18080
loopback_live=200 loopback_ready=200
```

The unit is enabled at boot and runs `docker compose up -d --wait`; the tunnel unit is separate
and enabled.

## 8. Resource measurement

| Metric | Before work | After staging |
|---|---|---|
| Load average | 0.35 / 0.35 / 0.34 | 0.75 / 0.96 / 0.72 |
| RAM used | 2,452 MiB | 3,300 MiB |
| Root disk | 79 G used / 72 G free (53%) | 87 G used / 63 G free (59%) |
| Staging containers | — | api 28.2 MiB, worker 16.7 MiB, caddy 11.1 MiB, postgres 30.9 MiB |

Disk growth is Docker images and build cache: `docker system df` reports 19.52 GB images
(13.67 GB reclaimable), 636.7 MB volumes, 6.32 GB build cache. 63 GB remains free; the disk guard
floor is untouched. Other projects were not restarted: the seven `bergel-*` containers and
`drpargal-dev-postgres-1` kept their prior uptimes; `cloudflared-engram.service` stayed active.

## 9. Bounded static scanning

| Scan | Caps | Result |
|---|---|---|
| gitleaks 8.30.1 | full history, `--redact`, 120 s | 68 commits, no leaks; two documented non-secret `pg_dump --restrict-key` false positives ignored by exact fingerprint |
| semgrep 1.182.1 `p/ci` | 180 s, `--timeout 120`, `--max-memory 2048`, excludes node_modules/graphify-out/.git/dist/.turbo | 1 pre-existing accepted finding (`minimumReleaseAge: 1440` vs 10080 recommendation, Increment 2); 0 findings in changed files |
| trivy 0.76.1 fs | 600 s, `--timeout 10m`, HIGH/CRITICAL, skip node_modules/.git/graphify-out/.turbo/dist | 0 vulnerabilities, 0 misconfigurations; Dockerfiles clean |
| trivy config `infra` | 300 s, HIGH/CRITICAL | 0 files detected (compose filename not recognized); compose invariants are covered by `scripts/staging-guard.sh` |

No dynamic pentest was run: it is not authorized for this round, and L-09 requires explicit Red
authorization for the target.

## 10. Graphify and archify receipts

- Graph before: 1,386 nodes / 2,264 links / 95 communities at `3284945`.
- Graph after: 1,582 nodes / 2,585 links / 113 communities at `5c6fdbc`; 39 files re-extracted.
- Impact queries ran before the first edit (`createApp`/health, `loadApiConfig`, `OutboxWorker`,
  compose) and again after; both were budget-truncated and are graded shallow, not exhaustive.
- The AST extractor models `.yml` and shell scripts as data nodes only; endpoint and config-key
  inventories were checked with `grep`, not inferred from node counts.
- Archify: `increment-7-staging-architecture.html` — validate, deliver, check, and browser-check
  passed; automated gates only, no human visual review. Receipts sit beside the HTML and hash to
  `da096114dc4d9c4b…`.

## 11. Tests and gates

- `pnpm check` exit 0 on the branch: naming, docs, staging guard, contracts, build, boundaries,
  typecheck, lint, tests.
- 186 tests / 24 files, 0 failed (api 61, contracts 29, db 23, contracts-gen 17, core 15,
  config 12, worker 12, guards 7, i18n 6, design-tokens 4).
- Contract snapshot: OpenAPI `defbb17c159bf35d45b734833854b00646b39e702959f51484dc4febff528923`,
  client `8f26f242810497fff18463f45d808c436bb56db89c09990aa1c576aa46057c3c`.
- CI runs `verify`, `security`, `analyze` on the PR head.

## 12. Secrets custody

`/etc/dr-pargal/secrets/staging.env` (0600) holds generated DB role passwords, the rate-limit
pepper, DSNs, and the Ed25519 signing key pair as escaped single-line values (Compose expands
`\n`). The separate PEM files remain 0600/0644 for operators. No secret entered the repository,
a log, or this receipt. The Access service token existed only in a 0600 file and was deleted
after the smoke run.

## 13. Not verified / open

- **Owner interactive login** through the one-time PIN was not exercised; the allow policy and
  the deny-by-default behaviour were verified by API and by the 302.
- **Brevo transport and SPF/DKIM/DMARC** are out of this session's scope and remain open; the
  worker still uses the log transport.
- **Host reboot** was not performed; restart survival is proven for the unit, not the boot path.
- **Dynamic pentest / Strix** not run (no authorization; static review still owed at Increment 10).
- **Reproducible image digests** are not achieved; receipts record per-build image IDs.
- **CORS preflight bypass** is edge configuration: any non-preflight request still requires
  Access; the API still enforces the exact-origin allowlist.
- **Transfer to another host** was not exercised.
