# Android Signing Key — Fingerprint and Custody

**Status:** Generated 2026-12-10 12:30 UTC. **First signed release 2026-12-19 23:47 UTC**
(2026-12-20 Africa/Cairo): `v1.0.0` internal release 1, versionCode `1`, `arm64-v8a` APK
`dr-pargal-academy-1.0.0.apk`, 25,831,144 bytes, SHA-256 `93dc3c4cd9e8c98d21b5d5e17ae524ebe31a7583d2cdd886f9c60eedbb3b377a`,
signature verified with `apksigner verify --print-certs` against the fingerprint below.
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
- Two owner offline copies remain recorded pending owner action (STATE 2026-12-10); the working encrypted keystore, its R2 copy and owner-transfer copy were used/verified for internal release 1 and left unchanged.

## Verification

```bash
# Encrypted at rest; decrypt on the controlled host only with the sealed passphrase.
keytool -list -v -keystore <temporary-decrypted-keystore> -storepass:env STOREPASS
apksigner verify --print-certs <release.apk>
```

Pass: the SHA-256 in the APK matches the value above; the signer is not the AOSP test key. The
temporary decrypted keystore is 0600 in a 0700 scratch directory and is overwritten/removed after
the build; the encrypted keystore, passphrase file and their hashes are unchanged.

## Signed releases

| Release | Signed (UTC) | Artifact | Size | SHA-256 | Certificate SHA-256 |
|---|---|---|---|---|---|
| Internal release 1 | 2026-12-19 | `dr-pargal-academy-1.0.0.apk` (v1.0.0, code 1, arm64-v8a) | 25,831,144 B | `93dc3c4cd9e8c98d21b5d5e17ae524ebe31a7583d2cdd886f9c60eedbb3b377a` | `B0:42:FD:DD:D2:02:E7:1F:BB:8D:DA:96:AD:D3:F9:95:B6:06:84:CF:20:F9:B1:4F:CF:6B:A1:BB:AF:DB:89:01` |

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
| First release signed | Internal release 1 (Phase-0 key, verified) | Host root | 2026-12-20 |
