# ADR-0019: Staging environment, deployment, and ingress

**Status:** Accepted — merged as `4d1fe3a` via PR #20 under owner approval
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

P-B approved `staging.ahmedsaleh.pro` with a project-scoped Cloudflare Tunnel and Access, no public port, and no UFW change. ADR-0003 fixed the production topology and resource caps; no staging environment, container images, unit files, deploy path, or rollback procedure existed. Increment 7 must make the backend deployable and verifiable before backups and monitoring.

## Decision

- **One Compose project, four runtime services.** `drpargal-stg` runs `caddy`, `api`, `worker`, and `postgres`; a `migrate` service exists only under the `tools` profile. Caddy publishes `127.0.0.1:18080`; the API, worker, and Postgres publish nothing. An edge network (`172.28.0.0/24`) carries Caddy and the API, and an internal data network (`172.29.0.0/24`) carries Postgres and the worker; no public port is opened and UFW is unchanged. The edge network is deliberately not internal: Docker does not bind a published port through an internal-only network, and the only published port is Caddy on `127.0.0.1:18080`.
- **Resource caps follow ADR-0003.** Caddy 0.25 CPU / 64 MB; API 1.0 / 512 MB; worker 3.5 / 4 GB with `cpu_shares: 256`; Postgres 1.5 / 2 GB.
- **Container bind is an explicit, narrow exception.** `DPA_API_HOST=0.0.0.0` is accepted only with `DPA_CONTAINER_BIND_ALLOWED=1`; the default still refuses every non-loopback bind. The exception is valid only because no API port is published; the guard test proves the default refusal remains.
- **Trusted proxy networks are configured, not assumed.** The API trusts `CF-Connecting-IP` only from loopback or from `DPA_TRUSTED_PROXY_CIDRS` (the edge subnet), so rate-limit keys remain per-client behind Caddy.
- **Base images are digest-pinned.** Node 26.12.0, Caddy 2.11.9, and PostgreSQL 18.7 are referenced by `@sha256`. Application images are built from the repository and tagged with the deploy tag; the deploy receipt records their image IDs.
- **Deployment happens from an annotated Git tag.** `deploy-staging.sh` fetches tags, refuses a lightweight tag, checks out the tag into `/srv/drpargal/staging/repo`, applies role passwords from the managed store, runs migrations, starts the stack, and proves `/health/live` and `/health/ready` through Caddy. A receipt records tag, commit, image IDs, and health.
- **Rollback is a tag move with a receipt.** `rollback-staging.sh <tag>` deploys the previous tag and records the tag it came from. Migrations are forward-only and unchanged by this increment; rollback is an image/tag rollback, not a schema rollback.
- **Ingress is one dedicated tunnel.** `drpargal-stg-ingress` uses a local config and a 0600 credentials file in `/etc/cloudflared`. No other project's tunnel is reused or modified.
- **Access is created before DNS.** A self-hosted application for `staging.ahmedsaleh.pro` allows the owner's email through the one-time-PIN IdP. The DNS CNAME is created only after the application exists. The temporary service token used by the smoke suite is a `non_identity` policy and is deleted after evidence is captured.
- **Origin hardening.** Caddy sends HSTS, nosniff, frame denial, referrer policy, permissions policy, COOP/CORP, and a `default-src 'none'` CSP, and removes the origin server header. The API repeats the header set and answers CORS only for exact configured origins. Debug output and stack traces stay off; unhandled errors return the JSON envelope.
- **Health is split.** `/health/live` never touches the database; `/health/ready` is a bounded (`2s`) database probe and answers 503 when unavailable. Containers and the unit gate on readiness.
- **Secrets live in the managed store.** `/etc/dr-pargal/secrets/staging.env` at 0600 plus mounted PEM files; generated values are never printed, never committed, and never placed in the PR.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Host processes under systemd | Couples the deployment to the host Node runtime and bypasses the pinned image |
| Publish Caddy on `0.0.0.0:443` | Opens a public port and requires a UFW change; rejected by P-B |
| Reuse the `bergel-dev-ingress` tunnel | Couples restart and rollback across projects; one tunnel per exposure |
| Create DNS before Access | Leaves a window where the hostname is reachable without the gate |
| Relax `assertLoopbackHost` unconditionally | Removes a working safety guard for a deployment-only need |
| Floating `:latest` base images | Unreviewed supply-chain change; violates the no-auto-update rule |
| Deploy from a branch tip | No immutable artifact to roll back to; a tag is the deployment identity |

## Consequences

- The staging stack consumes roughly 0.1–1 CPU and 200–600 MB at idle, inside the caps; measurements are recorded in the Increment 7 receipt.
- Access requires an owner login for browsers; automation uses a short-lived service token, deleted after the run.
- The API's container bind exception is visible in configuration and guarded by a test; every other bind remains refused.
- The staging hostname is protected by Access, not by obscurity; the tunnel credentials and Access policy are the boundary.
- A future production move reuses the same images, units, and deploy scripts with a different Compose project, hostname, and secret store.

## Evidence

- `infra/compose/compose.stg.yml`, `infra/compose/Caddyfile`, `infra/systemd/drpargal-stg*.service`
- `infra/scripts/deploy-staging.sh`, `rollback-staging.sh`, `provision-staging-ingress.py`, `smoke-staging.sh`
- `scripts/staging-guard.sh`
- `docs/verification/INCREMENT-7.md`
