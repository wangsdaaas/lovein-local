const { withInfoPlist } = require('expo/config-plugins');

module.exports = function withImageCache(config, options = {}) {
  const defaultLimitMB = options.defaultLimitMB || 128;
  return withInfoPlist(config, (mod) => {
    mod.modResults.LoveInDefaultImageCacheMB = defaultLimitMB;
    return mod;
  });
};
