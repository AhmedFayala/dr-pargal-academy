# Security Policy

## Reporting

Report vulnerabilities through **GitHub private vulnerability reporting** on this repository. Do not open a public issue containing a secret, a student record, or course content.

## Scope

This repository is public. The code, CI, and infrastructure definitions are world-readable. Security therefore does not depend on secrecy of the source.

## Non-negotiables

- No secret, key, credential, token, DSN, or password in git, CI logs, issues, or discussions.
- No student personal data and no course content in git.
- No production credential in a GitHub Actions secret unless the workflow genuinely needs it and the credential is scoped to a test resource.
- No release APK signing in CI. The release keystore stays on the controlled host and offline copies.
- No third-party Action without a pinned commit SHA and review.
- No `pull_request_target` workflow that checks out untrusted code.

## Controls in place

| Control | State |
|---|---|
| Secret scanning | Enabled by GitHub on the public repository |
| Push protection | Enabled by GitHub on the public repository |
| Code scanning | CodeQL workflow for GitHub Actions workflows; expanded when application code lands |
| Dependabot alerts | Enabled |
| Actions token | Read-only default; SHA pinning required; selected actions |
| Branch ruleset | `main`: PR, required checks, review, no force push, no deletion |
| Naming guard | Fails on the common Academy misspelling, unknown package IDs, and tracked secret files |
| Gitleaks | CI scan on every push and PR |

## Out of scope

The public marketing copy, pricing, and legal text are product/legal matters, not security reports. Report those through the owner channel.
