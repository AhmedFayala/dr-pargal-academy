#!/usr/bin/env bash
# Build the signed release APK on the controlled host (ADR-0038).
# No secret lives in this repository or in CI: the caller supplies the Phase-0
# keystore path and passwords as child-process environment variables. The
# generated Android project is recreated by `expo prebuild` and patched by the
# tracked config plugin `plugins/with-release-signing.js`.
set -euo pipefail

if [ "${CI:-}" = "true" ] || [ "${GITHUB_ACTIONS:-}" = "true" ]; then
  echo "refusing release signing in CI" >&2
  exit 1
fi

if [ -z "${EXPO_PUBLIC_API_BASE_URL:-}" ]; then
  echo "EXPO_PUBLIC_API_BASE_URL is required" >&2
  exit 1
fi
case "$EXPO_PUBLIC_API_BASE_URL" in
  https://*) ;;
  *) echo "release API base URL must be https" >&2; exit 1 ;;
esac

for name in DPA_RELEASE_KEYSTORE_PATH DPA_RELEASE_KEYSTORE_PASSWORD DPA_RELEASE_KEY_PASSWORD; do
  if [ -z "${!name:-}" ]; then
    echo "missing required release signing variable: $name" >&2
    exit 1
  fi
done
if [ ! -f "$DPA_RELEASE_KEYSTORE_PATH" ]; then
  echo "release keystore file is missing at the supplied path" >&2
  exit 1
fi

ABI="${1:-arm64-v8a}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
export NODE_ENV=production
export NODE_PATH="$ROOT/node_modules/.pnpm/node_modules"

cd "$ROOT"
pnpm --filter @dr-pargal/mobile prebuild
cd apps/mobile/android
./gradlew assembleRelease -PreactNativeArchitectures="$ABI" --no-daemon

APK="$ROOT/apps/mobile/android/app/build/outputs/apk/release/app-release.apk"
if [ ! -f "$APK" ]; then
  echo "release APK was not produced" >&2
  exit 1
fi
echo "ABI=$ABI"
stat -c 'bytes=%s path=%n' "$APK"
sha256sum "$APK"
