# Android Signing Key — Fingerprint and Custody

**Status:** Phase 0 generation in progress.
**Application ID:** `pro.ahmedsaleh.drpargal`
**Key algorithm:** RSA 4096
**Validity:** 10,000 days
**Alias:** `drpargal`
**Keystore:** `/etc/dr-pargal/keys/drpargal-release.jks` (0600, outside the repository)
**Certificate SHA-256:** PENDING
**Certificate SHA-1:** PENDING

## Rules

- Generated once. Never regenerate. A new key means every student must uninstall and reinstall.
- Encrypted at rest. The passphrase is in the owner's password manager and a sealed offline copy; it is never in git, chat, a command line, or CI.
- Two offline copies: one owner-controlled encrypted volume, one sealed offline copy held by the owner.
- No release signing in CI. CI may build an unsigned or debug APK for tests; the release APK is signed only on the controlled host.
- The public fingerprint is recorded here; the private key and passphrase are never recorded.
- Android developer registration is deferred by owner ruling; when it happens, the registered certificate fingerprint must match this record.

## Verification

```bash
keytool -list -v -keystore /etc/dr-pargal/keys/drpargal-release.jks -alias drpargal
apksigner verify --print-certs <release.apk>
```

Pass: the SHA-256 in the APK matches the value above; the signer is not the AOSP test key.

## Custody record

| Item | Location | Custodian | Verified |
|---|---|---|---|
| Encrypted keystore | `/etc/dr-pargal/keys/drpargal-release.jks.enc` | Host root | pending |
| Passphrase | Owner password manager | Owner | pending |
| Offline copy 1 | Owner encrypted volume | Owner | pending |
| Offline copy 2 | Owner sealed offline copy | Owner | pending |
| Fingerprint | This file | Repository | pending |
