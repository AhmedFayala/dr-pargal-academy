/**
 * Expo config plugin: make the Android window background the same day/night
 * resource as the native splash (`@color/splashscreen_background`, defined in
 * values and values-night by expo-splash-screen). Any frame between the native
 * splash and the first React frame is then theme background instead of the
 * platform default black.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- Expo config plugins are
 * loaded as CommonJS by `expo prebuild`; the generated project is not an ESM tree. */
const { withAndroidStyles } = require("expo/config-plugins");
const { assignStylesValue, getAppThemeGroup } = require("expo/config-plugins").AndroidConfig.Styles;

module.exports = function withWindowBackground(config) {
  return withAndroidStyles(config, (configWithStyles) => {
    configWithStyles.modResults = assignStylesValue(configWithStyles.modResults, {
      add: true,
      parent: getAppThemeGroup(),
      name: "android:windowBackground",
      value: "@color/splashscreen_background",
    });
    return configWithStyles;
  });
};
