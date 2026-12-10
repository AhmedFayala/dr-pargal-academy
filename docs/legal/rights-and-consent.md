# Rights, Ownership, and Consent

**Status:** Draft for counsel and product copy. Not legal advice.

## Content ownership and rights page

The page must state, in clear Arabic and English:

- Who owns the lectures, slides, notes, assessments, brand, and app.
- The student receives a personal, non-transferable, revocable license to view, not to own or redistribute.
- Recording, screenshotting beyond personal use, downloading, sharing keys, resale, and public performance are prohibited.
- The player uses a visible per-user watermark and session audit; leaks are attributable.
- Consequences: suspension, revocation, and lawful action.
- How to report a copyright or ownership issue.

## Consent text (draft v1)

> By creating an account, I confirm that I have read and understood the Privacy Policy (version 2026-12-10-v1) and the Terms of Use, and I consent to the processing of my account, device, usage, and payment data as described. I understand that I can withdraw consent and request access, correction, deletion, or export through the contact channel. This consent is recorded with its version and timestamp.

The checkbox is unchecked by default and separate from the terms acceptance. The exact text hash is stored with the consent record.

## Data-rights workflow

| Request | Action | Evidence |
|---|---|---|
| Access | Export account, consent, entitlements, progress, payment references | JSON + CSV, time-limited download |
| Correction | Update email/name; admin corrects immutable fields with reason | Audit log |
| Deletion | Revoke sessions, anonymize personal fields, retain financial/audit records as required | Audit log + deletion receipt |
| Export | Same as access, machine-readable | Download receipt |
| Withdraw consent | Restrict optional processing; explain consequences | Consent record + audit log |

## Guardians and minors

Registration is open to any age by owner ruling. The `guardian_consents` table and the `minors_enabled` flag exist; the flag is false. No guardian flow is active until counsel approves the mechanism and the owner enables it.

## Counsel review

Counsel must review the four public pages, the consent text, the retention periods, the processor list, and the cross-border basis before launch.
