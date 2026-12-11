// Learn more: https://docs.expo.dev/guides/customizing-metro/
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const { createMediaRangeMiddleware } = require('./utils/mediaRangeServer');

const config = getDefaultConfig(__dirname);

// Ensure local video & WebVTT caption assets are recognized by Metro
if (config.resolver && Array.isArray(config.resolver.assetExts)) {
  for (const ext of ['mp4', 'webm', 'vtt']) {
    if (!config.resolver.assetExts.includes(ext)) {
      config.resolver.assetExts.push(ext);
    }
  }
}

const mediaDirs = [
  path.resolve(__dirname, 'public', 'media'),
  path.resolve(__dirname, 'assets', 'media'),
];

const mediaRangeMiddleware = createMediaRangeMiddleware(mediaDirs);

// Intercept `/media/*` requests in Metro dev server with strict RFC 7233 206 byte-range support
const existingEnhanceMiddleware = config.server && config.server.enhanceMiddleware;
config.server = {
  ...config.server,
  enhanceMiddleware: (metroMiddleware, metroServer) => {
    const baseMiddleware = existingEnhanceMiddleware
      ? existingEnhanceMiddleware(metroMiddleware, metroServer)
      : metroMiddleware;

    return (req, res, next) => {
      mediaRangeMiddleware(req, res, () => baseMiddleware(req, res, next));
    };
  },
};

module.exports = config;
