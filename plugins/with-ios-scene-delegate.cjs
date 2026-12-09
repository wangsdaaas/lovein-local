const { withInfoPlist } = require('expo/config-plugins');

/**
 * Configures default privacy shield metadata in Info.plist.
 * Runtime background blur is handled directly by LocalAppLockModule via
 * UIApplication.willResignActiveNotification so Expo AppDelegate stays intact.
 */
module.exports = function withIosSceneDelegate(config) {
  return withInfoPlist(config, (mod) => {
    mod.modResults.LoveInPrivacyShieldSupported = true;
    return mod;
  });
};
