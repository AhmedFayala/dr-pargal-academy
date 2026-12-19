import type { VersionGate } from "@dr-pargal/contracts";

/** The release columns the gate is built from (ADR-0029). */
export type ActiveRelease = {
  versionCode: number;
  versionName: string;
  minSupportedVersionCode: number;
  essential: boolean;
  apkUrl: string;
  apkSha256: string;
  releaseNotesUrl: string | null;
};

/**
 * The gate decision for one installed build (spec 0001, ADR-0008, ADR-0029).
 * Below the floor is always blocking; an essential latest release blocks every
 * older build even when it is at or above the floor. updateAvailable is the
 * non-blocking Update / Later case.
 */
export function evaluateVersionGate(
  release: ActiveRelease,
  versionCode: number,
): VersionGate {
  const updateRequired =
    versionCode < release.minSupportedVersionCode ||
    (release.essential && versionCode < release.versionCode);
  return {
    minVersionCode: release.minSupportedVersionCode,
    latestVersionCode: release.versionCode,
    latestVersionName: release.versionName,
    essential: release.essential,
    apkUrl: release.apkUrl,
    sha256: release.apkSha256,
    releaseNotesUrl: release.releaseNotesUrl,
    updateRequired,
    updateAvailable: !updateRequired && versionCode < release.versionCode,
  };
}
