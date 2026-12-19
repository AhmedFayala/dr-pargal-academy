/**
 * Expo config plugin: release signing and size flags for the student APK.
 *
 * The generated Android project is not committed (Continuous Native Generation),
 * so the Phase-0 signing configuration must be applied during `expo prebuild`.
 * Secrets never enter the repository: the generated Gradle signing config reads
 * them from the build process environment, and any release task fails closed
 * when they are missing instead of falling back to the debug keystore.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- Expo config plugins are
 * loaded as CommonJS by `expo prebuild`; the generated project is not an ESM tree. */
const { withAppBuildGradle, withGradleProperties } = require("expo/config-plugins");

const RELEASE_GUARD = `
// DPA release signing configured by plugins/with-release-signing.js (ADR-0038).
def dpaReleaseTaskRequested = gradle.startParameter.taskNames.any { it.toLowerCase().contains("release") }
if (dpaReleaseTaskRequested) {
    ["DPA_RELEASE_KEYSTORE_PATH", "DPA_RELEASE_KEYSTORE_PASSWORD", "DPA_RELEASE_KEY_PASSWORD"].each { envName ->
        if (!System.getenv(envName)) {
            throw new GradleException("Release build requires environment variable " + envName + " (external Phase-0 keystore)")
        }
    }
}
`;

const RELEASE_SIGNING_CONFIG = `
        release {
            // Exclusive release signing: the Phase-0 keystore outside this repository.
            // No debug keystore fallback exists for release builds.
            def releaseStorePath = System.getenv("DPA_RELEASE_KEYSTORE_PATH")
            if (releaseStorePath) {
                storeFile file(releaseStorePath)
                storePassword System.getenv("DPA_RELEASE_KEYSTORE_PASSWORD")
                keyAlias System.getenv("DPA_RELEASE_KEY_ALIAS") ?: "drpargal"
                keyPassword System.getenv("DPA_RELEASE_KEY_PASSWORD")
                storeType System.getenv("DPA_RELEASE_KEYSTORE_TYPE") ?: "PKCS12"
            }
        }`;

const RELEASE_BLOCK_ANCHOR =
  "            // Caution! In production, you need to generate your own keystore file.\n" +
  "            // see https://reactnative.dev/docs/signed-apk-android.\n" +
  "            signingConfig signingConfigs.debug\n";

/**
 * Pure transformation so the guard test can exercise it without running Expo.
 * Fails loudly when the template shape changes instead of silently leaving the
 * release variant on the debug key.
 */
function applyToBuildGradle(source) {
  if (source.includes("// DPA release signing configured by")) {
    return source;
  }
  if (!source.includes(RELEASE_BLOCK_ANCHOR)) {
    throw new Error("with-release-signing: release signing block not found in build.gradle");
  }
  const signingConfigsAnchor = "    signingConfigs {\n";
  if (!source.includes(signingConfigsAnchor)) {
    throw new Error("with-release-signing: signingConfigs block not found in build.gradle");
  }
  const debugBlockEnd =
    "        debug {\n" +
    "            storeFile file('debug.keystore')\n" +
    "            storePassword 'android'\n" +
    "            keyAlias 'androiddebugkey'\n" +
    "            keyPassword 'android'\n" +
    "        }\n" +
    "    }\n";
  if (!source.includes(debugBlockEnd)) {
    throw new Error("with-release-signing: debug signing block shape changed in build.gradle");
  }
  let next = source.replace(
    debugBlockEnd,
    "        debug {\n" +
      "            storeFile file('debug.keystore')\n" +
      "            storePassword 'android'\n" +
      "            keyAlias 'androiddebugkey'\n" +
      "            keyPassword 'android'\n" +
      "        }\n" +
      RELEASE_SIGNING_CONFIG +
      "\n    }\n",
  );
  next = next.replace(
    RELEASE_BLOCK_ANCHOR,
    "            // Caution! In production, you need to generate your own keystore file.\n" +
      "            // see https://reactnative.dev/docs/signed-apk-android.\n" +
      "            signingConfig signingConfigs.release\n",
  );
  next = next.replace(
    /^(apply plugin: "com\.android\.application"\n)/m,
    "$1" + RELEASE_GUARD,
  );
  if (!next.includes(RELEASE_GUARD)) {
    throw new Error("with-release-signing: application plugin header not found in build.gradle");
  }
  if (next.includes(RELEASE_BLOCK_ANCHOR)) {
    throw new Error("with-release-signing: release variant still points at the debug keystore");
  }
  if (!next.includes("            signingConfig signingConfigs.release\n")) {
    throw new Error("with-release-signing: release signing config was not installed");
  }
  return next;
}

function applyGradleProperties(properties) {
  const want = {
    "android.enableBundleCompression": "true",
    "android.enableShrinkResourcesInReleaseBuilds": "true",
    "android.enableMinifyInReleaseBuilds": "true",
  };
  for (const [name, value] of Object.entries(want)) {
    const existing = properties.find((item) => item.type === "property" && item.key === name);
    if (existing) existing.value = value;
    else properties.push({ type: "property", key: name, value });
  }
  return properties;
}

function withReleaseSigning(config) {
  config = withAppBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== "groovy") {
      throw new Error("with-release-signing: expected a Groovy build.gradle");
    }
    cfg.modResults.contents = applyToBuildGradle(cfg.modResults.contents);
    return cfg;
  });
  config = withGradleProperties(config, (cfg) => {
    cfg.modResults = applyGradleProperties(cfg.modResults);
    return cfg;
  });
  return config;
}

module.exports = withReleaseSigning;
module.exports.applyToBuildGradle = applyToBuildGradle;
module.exports.applyGradleProperties = applyGradleProperties;
module.exports.RELEASE_ENV = [
  "DPA_RELEASE_KEYSTORE_PATH",
  "DPA_RELEASE_KEYSTORE_PASSWORD",
  "DPA_RELEASE_KEY_PASSWORD",
];
