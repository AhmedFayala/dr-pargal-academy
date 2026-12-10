# Dr. Pargal Academy

Protected course-viewing platform for **Dr. Pargal Academy**.

**Status:** Phase 0 — proof, inventory, and paper. No application code, no production deployment, no student data.

## What this repository is

This is the public source of record for the Dr. Pargal Academy platform: the Android app, the API, the admin surface, the media pipeline, the deployment definitions, and the operating documents.

The repository is **public by owner ruling**. The code is world-readable. That is a security constraint, not a marketing choice: no secret, key, credential, student record, or course content may ever enter this repository.

There is **no license file** at this time. All rights are reserved. Public visibility does not grant a license to use, copy, modify, or redistribute the code or content.

## Rulings that govern this repository

| Topic | Ruling |
|---|---|
| Repository | Public, GitHub Free plan; branch ruleset, secret scanning, code scanning, Dependabot |
| Access | Owner grants full access and full control; no approval tiers |
| Registration | Open to any age; guardian-consent seam built but disabled; minimal data; legal review before launch |
| Storage | Cloudflare R2, starting inside the 10 GB free tier; paid R2 or other storage only by later owner decision |
| Domain | `ahmedsaleh.pro`; `app.` API/admin, `academy.` site/waitlist, `media.` encrypted media, `get.` APK |
| Android package | `pro.ahmedsaleh.drpargal` |
| Signing key | Generated once in Phase 0; RSA 4096; encrypted; two offline copies; fingerprint in repository; never signed in CI |
| Android developer registration | Deferred until after launch; the owner accepts a possible package/key change and reinstall |
| Product | One course product with per-course entitlement; manual verified transfer first, then Paymob |
| Language | Arabic-first UI with English toggle and full RTL |
| Email | Brevo to start, with SPF/DKIM/DMARC |
| Backups | Off-host, with a monthly restore drill |
| Tooling | Staged adoption; each tool enters at its proof gate, pinned; newest-major versions are a proof obligation with a documented fallback |

## Layout

```text
apps/        mobile, admin, public site (Phase 1+)
services/    api, worker (Phase 1+)
packages/    contracts, db, core, config (Phase 1+)
infra/       compose, caddy, postgres, systemd, bench
docs/        ADRs, specs, runbooks, verification, security, legal
scripts/     naming guard, docs check, evidence, state verification
```

No application code exists yet. The directories are placeholders for the Phase 1 build.

## Documents

- `AGENTS.md` — project law for every session, human or agent.
- `docs/STATE.md` — current phase, deployed state, open decisions, next actions.
- `docs/adr/` — accepted decisions with rejected alternatives.
- `docs/specs/` — product and interface specifications.
- `docs/runbooks/` — cold start, deploy, restore, incident.
- `docs/verification/` — evidence receipts and templates.
- `docs/security/signing-key.md` — fingerprint and custody procedure.
- `docs/legal/` — counsel questions and draft policy outlines (not legal advice).

## Commands

```bash
bash scripts/naming-guard.sh      # spelling/identifier/secret-file guard
bash scripts/docs-check.sh        # required documents and links
bash scripts/evidence.sh          # tool and commit evidence block
bash scripts/verify-state.sh      # repo + docs + naming verification
```

## Security

Read `SECURITY.md`. Report vulnerabilities through GitHub private vulnerability reporting. Never open a public issue containing a secret, student record, or course content.

## License

No license is granted. All rights reserved.
