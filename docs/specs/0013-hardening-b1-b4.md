# Spec 0013 — B1–B4 hardening increment

**Status:** implemented on `fix/hardening-b1-b4` (owner assignment 2026-12-19)
**Decision record:** `docs/adr/0034-hardening-b1-b4.md`

## 1. Requirement

Fix the five medium findings from the owner's review of B1–B4 and the five cheap low findings in
one hardening PR, each with a regression test that fails before and passes after. No new feature,
endpoint, app UI, or unrelated low finding; staging only; synthetic data only.

## 2. Functional requirements

| # | Requirement |
|---|---|
| H1 | App-config consent and `GET /v1/consent/requirements` pick the same deterministic current terms policy for ar+en rows sharing version and effective time: canonical `ar` preferred, `en` fallback; requirements item 1 equals app-config consent. |
| H2 | GCRA `consume` advances `tat` only when the request is allowed; denied requests leave debt unchanged; after a denied flood the stored debt stays bounded and a request after one emission interval is allowed. |
| H3 | Device list/revoke require an active `auth_sessions` row (`sid` + `sub`, not revoked, not expired) for unscoped tokens only; revoked-session access tokens answer 401 on both; scoped `device_management` tokens still list/revoke. |
| H4 | Slug is bounded at 160 characters in contract (`SlugSchema`) and database (courses and plans checks); a 160-char slug paginates across a page boundary with a valid cursor; 161 is refused by contract and DB. |
| H5 | Contracts generator emits non-null shared components and `anyOf: [$ref, {type:"null"}]` for nullable references; all six nullable-reference sites accept null; non-null quote `planAfter` stays non-null; generated client models the declared nullability; regenerated artifacts. |
| H6 | `GET /v1/consent/records` SQL bounds rows at 500 (`limit 500`); 501 stored rows answer 200 with the 500 newest. |
| H7 | Display names reject C0/C1 controls, DEL, bidi controls and zero-width/format characters on `PATCH /v1/auth/me` and registration; normal Arabic/English names still pass. |
| H8 | `/v1/consent/requirements`, `/v1/consent/accept` and `/v1/consent/records` consume the global auth bucket; an exhausted bucket answers 429 with `Retry-After`. |
| H9 | `AuthService.adminLogin` and its unused helpers are removed; admin HTTP login remains on `AdminService` two-step flow; no endpoint/contract change. |
| H10 | An app-config test with two active releases proves the higher `version_code` row wins regardless of insertion order. |

## 3. Contract and database

- Contract: `SlugSchema` gains `maxLength: 160`; nullable references normalized as H5; digests
  regenerated and recorded in the verification document.
- Database: migration `0015_slug_length` adds `courses_slug_len_ck` and `plans_slug_len_ck`
  (`length(slug) <= 160`); 16 migrations / 28 tables; rollback drops both constraints.
- No new operation, error code, grant, RLS policy, listener, or dependency.

## 4. Security requirements

- NC-1: canonical locale selection is deterministic and matches spec 0002 (both locales same
  version/effective; Arabic-first).
- NC-2: limiter admits no more than limit/window + burst under flood; denied requests do not
  compound debt.
- NC-3: revoked sessions cannot list/revoke devices via still-valid access tokens; scoped
  tokens stay confined to device routes.
- NC-4: slug bound removes the cursor-overflow error path.
- NC-5: published schema accepts every value the Zod contract and API return (null restored),
  and no longer accepts null where the contract forbids it.
- NC-6: display names reject control and spoofing format characters.
- NC-7: consent routes share the global auth bucket; consent read-back is bounded in SQL.

## 5. Acceptance criteria

1. Each of H1–H10 has a regression test observed RED before the fix and GREEN after, with the
   reason for failure recorded.
2. Forced `pnpm check` 19/19 green; test counts reconciled against baseline 498 tests / 56 files.
3. Contracts regenerated with digests; JSON Schema nullability assertions pass; client types
   updated.
4. One PR with verify, security, analyze and CodeQL green on the final head.
5. Staging deploy by annotated tag with pre-deploy backup and rollback recorded; live probe of
   touched surfaces with synthetic data and baseline restored exactly.
