# S0 — physical-device proof (student Android app programme)

**Date/time:** 2026-12-19 (Africa/Cairo)
**Status:** BLOCKED — no physical Android device is reachable; no device evidence was
produced and none was simulated. The partner checkpoint for the S0 method and the
opaque-first thresholds is `docs/verification/INCREMENT-B1-APP-CONFIG.md` §1.1–1.2.
Per the assignment, execution continued to B1.

## Probe evidence (OBSERVED, 2026-12-19)

| Check | Command | Result |
|---|---|---|
| ADB devices | `adb devices -l` | `List of devices attached` — empty (exit 0); no device in any state |
| Phone reverse bridge | `timeout 2 bash -c '</dev/tcp/127.0.0.1/2222'` | `Connection refused` (exit 1); `ss -ltnp` shows no listener on 2222 |
| USB bus | `lsusb` | Only the QEMU tablet (host virtual device) and root hubs; no Android phone |
| Host Android tooling present | `which adb gradle java` | `/opt/android-sdk/platform-tools/adb`, `/usr/local/bin/gradle`, `/usr/bin/java`; `/opt/android-sdk/platforms/{android-36,android-37.0,android-37.2}` |
| Emulator only | `lsusb` / device list | An emulator exists from Phase 0 (K3 emulator proof), but an emulator is not a physical device and its numbers cannot stand in |

The POCO X3 GT (`chopin`) phone is **not** attached: the bridge is phone-initiated
and is down (`127.0.0.1:2222` refused), and even with the bridge up the device
(Dimensity 1100, 8 GB RAM, 120 Hz AMOLED) is a 2021 mid-range phone, not the low-end
target the gate requires.

## What is needed from the owner (exact)

1. Attach a **low-end physical Android device** to `myai` by USB with USB debugging
   authorised for the host, or tell me which physically reachable device you accept
   as the low-end target. Suggested floor: ≤ 4 GB RAM or an Android Go-class device,
   ideally API 29–33; if you accept the POCO X3 GT as the target, start its bridge
   (`bridge start` on the phone) and say so explicitly — it is mid-range, so it would
   prove glass on that device, not on low-end hardware.
2. One owner sign-off that the gate thresholds in the checkpoint (§1.2) are the ones
   to measure against.

Until then, five S0 receipts remain open: bottom-bar glass/opaque travel frame
statistics (repeated runs), AES-128 key fetch with auth headers through the player,
secure-screen and watermark behaviour, background pause with PiP off, and the
signed-bundle apply/rollback dry run. No product code, no bundle mechanism, and no
emulator result will be presented as a substitute.

## Scope note

This increment added no product code for S0. The file is the receipt; the device
work is unblocked by the two owner actions above.
