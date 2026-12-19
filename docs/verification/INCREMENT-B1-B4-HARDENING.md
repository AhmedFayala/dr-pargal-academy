# B1–B4 hardening increment — verification record

**Date/time:** 2026-12-19 (Africa/Cairo)
**Assignment:** hardening only — five medium findings from the owner's B1–B4 line review plus five cheap lows; one PR; staging only; synthetic data only.
**Starting main:** `d782467` (B4 docs close-out)
**Starting staging:** tag `staging-2026.12.19.5` → `200327efe599e96e96db21037bed6fac714d0669`
**Branch:** `fix/hardening-b1-b4`
**Decision record:** `docs/adr/0034-hardening-b1-b4.md`
**Spec:** `docs/specs/0013-hardening-b1-b4.md`

## 1. Partner checkpoint — recorded before any product code

### 1.1 Ground truth verified (OBSERVED, 2026-12-19)

- `main` = `d782467`, clean; `scripts/verify-state.sh` PASS (deployed tag
  `staging-2026.12.19.5`, loopback live/ready 200); 15 migrations / 28 tables; baseline
  **498 tests / 56 files**.
- Existing graph current for source: `graphify-out/graph.json` `built_at_commit`
  `233a6dc4a9d1ee488d77ed1671ca752f3f9e4444`; `git diff --name-only 233a6dc..HEAD` lists
  docs files only. Pre-change queries captured under
  `/root/.hermes/cache/scratch/dpa-hardening/graph-before/` (six queries; BFS truncated,
  graded shallow).
- Skills loaded and used: `engram-core-sprint-development`, `test-driven-development`,
  `graphify`, `git-workflow-and-versioning`.

### 1.2 Finding dispositions

| Finding | Verdict | Evidence (path:line) | Fix |
|---|---|---|---|
| 1 consent locale nondeterminism + false mirror | Confirmed | `services/api/src/app-config/store.ts:50-56`; `services/api/src/auth/store.ts:421-427`; `packages/db/src/schema.ts:141-145`; spec 0002 line 16; `packages/contracts/src/app-config.ts:69-71` | Canonical `ar` preference (`locale='ar'` desc, `locale` asc) in both queries; requirements dedupe + newest-first ordering; ar/en test |
| 2 limiter debt on denied requests | Confirmed | `services/api/src/auth/limiter.ts:41-64` advances `tat` before deciding | Advance only when allowed (GCRA); debt-bounded + recovery tests |
| 3 revoked device token reaches device routes | Confirmed | `services/api/src/devices/routes.ts:18-41`; `services/api/src/auth/service.ts:819-840`; TTL `params.ts:14`; scoped `sid` `service.ts:415-423` | Active `auth_sessions` row required for unscoped tokens only; scoped token exempt; regression test |
| 4 catalog cursor breaks at slug ≥188 | Confirmed | `packages/contracts/src/primitives.ts:19`; `0000_plain_carmella_unuscione.sql:80`; `packages/contracts/src/catalog.ts:69,76`; `services/api/src/catalog/service.ts:21-30`; 260 > 256 | Bound slug 160 in contract + migration `0015` checks; max cursor 220; boundary test 160/161 |
| 5 generator loses nullable references | Partially confirmed; root confirmed, stated symptom corrected | `openapi.v1.json:1287-1291`, `1403-1415`, `2193`; `tools/contracts-gen/src/document.ts:112-162`; zod-to-openapi 9.1.0 metadata inheritance; JSON Schema rejects `EntitlementReadResponse.plan: null` while Zod accepts | Pre-register canonical non-null components children-first; normalize nullable `allOf` → `anyOf`; regenerate; nullability assertions |
| L1 consent records SQL bound | Confirmed | `services/api/src/auth/store.ts:451-456`; `packages/contracts/src/consent.ts:79` | `limit 500` + 501-row test |
| L2 display-name characters | Confirmed | `packages/contracts/src/auth.ts:148-158` (C0/DEL only); `RegisterRequestSchema.name` unrestricted | Shared explicit C1/bidi/zero-width range rule on update + register; tests |
| L3 consent routes global auth bucket | Confirmed | `services/api/src/auth/routes.ts:138` only `/v1/auth/*`; consent routes 380-407 | Middleware for `/v1/consent/*` on same bucket; tiny-bucket test |
| L4 dead uncapped admin login path | Confirmed | `services/api/src/auth/service.ts:1066-1126` no callers; HTTP admin login uses `AdminService.login/confirm` | Remove `adminLogin` + unused `issueSession`, `ADMIN_AUDIENCE`, `csrfSecret`; keep exported `csrfTokenFor` |
| L5 two-active-releases ordering test | Confirmed | `services/api/src/app-config/store.ts:18-31`; unique `(platform, version_code)` `schema.ts:105`; only one-active test exists | Add two-active test inserted in both orders asserting higher `version_code` truth |

### 1.3 Challenges answered

- **Limiter abuse protection:** admitted limit/burst unchanged; denied responses still
  429 + `Retry-After`; only rejected attempts stop compounding the TAT. `penalise()`
  failed-login lockout untouched. Debt capping rejected as non-standard and still
  extendable to the cap.
- **Limited management token:** conditional on `claims.scope === undefined`; a scoped
  `device_management` token has no `auth_sessions` row (`sid` is `auth_tokens.id`), and
  its existing list/revoke test remains the guard.
- **Generator change scope:** full document build before/after compared; only three
  conflated components (`StudentPlanRef`, `AdminPlanRef`, `LocalizedMessage`) and six
  nullable-reference sites change; every other component is unchanged (snapshot test and
  regenerated diff prove it).
