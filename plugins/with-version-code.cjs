module.exports = function withVersionCode(config, options = {}) {
  const buildNumber = String(options.buildNumber || '100');
  config.ios = config.ios || {};
  config.ios.buildNumber = buildNumber;
  config.android = config.android || {};
  config.android.versionCode = Number(buildNumber) || 100;
  return config;
};
