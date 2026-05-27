// Learn more: https://docs.expo.dev/guides/monorepos
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// Watch the monorepo root in addition to whatever Expo's default config
// already watches (pnpm symlinks etc.). Concat rather than replace so the
// default watch entries Expo needs aren't dropped.
config.watchFolders = [...(config.watchFolders ?? []), monorepoRoot];

// Let Metro resolve packages from the app's node_modules and the
// monorepo root's node_modules (pnpm hoists some deps there).
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

module.exports = config;
