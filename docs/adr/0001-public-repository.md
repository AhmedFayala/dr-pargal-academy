# ADR-0001: Public repository on GitHub Free

**Status:** Accepted — owner ruling, 2026-12-10
**Date:** 2026-12-10
**Deciders:** Ahmed (Lead Architect), Hermes

## Context

The GitHub account is on the Free plan. Live checks on a private Free repository returned 403 for branch protection and rulesets, and code scanning and secret scanning are unavailable on private repositories without GitHub Advanced Security (which requires Team or Enterprise). The owner declined a Pro upgrade and ruled the repository public.

## Decision

- Repository `AhmedFayala/dr-pargal-academy` is **public**.
- The `main` branch is protected by a repository ruleset with a required pull request, required status checks, one review, no force push, and no deletion.
- GitHub secret scanning and push protection are enabled by the public repository setting.
- Code scanning runs through a CodeQL workflow (starting with the `actions` language and expanding when application code lands).
- No secret, key, credential, student record, or course content may enter the repository.
- **No license file.** Public visibility does not grant a license; all rights are reserved.

## Alternatives rejected

| Alternative | Reason |
|---|---|
| Upgrade to GitHub Pro and keep the repository private | Owner declined the recurring cost; public Free provides the controls |
| Private Free repository without protections | No branch protection, rulesets, secret scanning, or code scanning; unacceptable for production |
| Public repository with a permissive license | Owner ruled no license file at this time; it can be added later by a separate decision |

## Consequences

- The source is world-readable. Security must not depend on obscurity.
- Every commit is a disclosure event. The naming guard, Gitleaks, secret scanning, and push protection are load-bearing.
- The owner account is the only reviewer. The ruleset requires a review; the owner account has an administrative bypass for emergency recovery, recorded in the PR.
- Contributors and agents must assume an attacker has read the code.

## Evidence

- Live API: `GET /repos/<private-repo>/rulesets` returned 403 on Free private; branch protection returned 403.
- GitHub Docs: Free includes branch protection and code/secret scanning for public repositories; private requires Pro/Team plus GHAS.
- Repository settings after creation: `secret_scanning: enabled`, `secret_scanning_push_protection: enabled`.
