# Changelog

All notable changes to this repository are recorded here. The format follows Keep a Changelog; versions follow SemVer once application releases begin.

## [Unreleased]

### Added — Phase 1 Increment 2 (2026-12-10)

- `packages/contracts`: Zod schemas and operation descriptors for auth, consent, app config/version gate, entitlement reads, admin auth, and health; strict unknown-field rejection; closed error envelope with `messageKey` and validation issue codes.
- Non-enumerating auth contract: register, email resend, and password-reset request always return `202 { "status": "accepted" }`; login is generic; `EMAIL_TAKEN` removed.
- Password reset separated from email verification: 6-digit verification code vs long single-use hashed reset token.
- Every POST accepts `Idempotency-Key` and documents `IDEMPOTENCY_CONFLICT`; every body operation states `x-max-body-bytes`; entitlement list is paginated (`limit` 1–100, `cursor`, `nextCursor`).
- OpenAPI 3.1.0 snapshot (`packages/contracts/openapi.v1.json`) and generated TypeScript client (`@dr-pargal/contracts/client`) with CI drift enforcement.
- `tools/contracts-gen`: generator, snapshot/check commands, artifact and i18n coverage tests.
- `packages/i18n`: complete `error.*` and `validation.*` catalogs in Arabic and English; update copy keys.
- Supply-chain gates: 24-hour minimum release age, no-downgrade trust policy, exotic sub-dependency block, Dependabot cooldown.
- Guard: repository-wide no-birth-date assertion over code and contract artifacts.
- Sequencing ruling: backend-first order; admin dashboard after the owner-approved design phase D1.
- Backend requirements document (`docs/specs/0004-backend-requirements.md`) with implemented/scheduled/deferred/rejected statuses.

### Added — Phase 0 (2026-12-10)

- Public repository `dr-pargal-academy` with branch ruleset, secret scanning, code scanning, Dependabot, and pinned Actions.
- Project law (`AGENTS.md`), state file (`docs/STATE.md`), ten ADRs (0001–0010), product specs for the update system and rights/privacy/consent.
- Verification template, cold-start runbook, legal drafts and counsel questions, signing-key custody document.
- Naming guard, docs check, evidence script, state verification script.
- R2 buckets `dpa-sources`, `dpa-media`, `dpa-artifacts`, `dpa-backup`.
