# Android Signing Key — Fingerprint and Custody

**Status:** Generated 2026-12-10 12:30 UTC. No release APK has been signed yet.
**Application ID:** `pro.ahmedsaleh.drpargal`
**Key algorithm:** RSA 4096
**Validity:** 10,000 days
**Alias:** `drpargal`
**Keystore:** `/etc/dr-pargal/keys/drpargal-release.p12.enc` (0600, outside the repository; AES-256-CBC, PBKDF2 600k)
**Certificate SHA-256:** B0:42:FD:DD:D2:02:E7:1F:BB:8D:DA:96:AD:D3:F9:95:B6:06:84:CF:20:F9:B1:4F:CF:6B:A1:BB:AF:DB:89:01
**Certificate SHA-1:** 5B:82:22:CF:1D:D4:B6:2E:4D:03:F1:59:9E:AD:0A:8C:BF:B6:74:3F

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
| Encrypted keystore (working) | `/etc/dr-pargal/keys/drpargal-release.p12.enc` | Host root | 2026-12-10 |
| Public certificate | `/etc/dr-pargal/keys/drpargal-release.cert.pem` | Host | 2026-12-10 |
| Off-host encrypted copy | `dpa-backup/signing/drpargal-release.p12.enc` | R2 | 2026-12-10 |
| Owner transfer copy | `/root/.hermes/custody/dr-pargal-signing/drpargal-release.p12.enc` | Owner | prepared |
| Passphrases | `/etc/dr-pargal/secrets/signing.env` (0600) + owner password manager | Host root + Owner | passphrase record sealed; owner copy pending |
| Offline copy 1 | Owner encrypted volume | Owner | **pending owner action** |
| Offline copy 2 | Owner sealed offline copy | Owner | **pending owner action** |
| Fingerprint | This file | Repository | 2026-12-10 |
