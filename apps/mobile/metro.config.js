// Learn more: https://docs.expo.dev/guides/monorepos
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

// 1. Watch all files in the monorepo so workspace packages hot-reload.
config.watchFolders = [monorepoRoot];

// 2. Let Metro resolve packages from both the app's node_modules and the
//    monorepo root's node_modules (pnpm hoists some deps there).
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(monorepoRoot, 'node_modules'),
];

// 3. Force Metro to use only the explicit paths above — don't walk up
//    looking for ancestors' node_modules. Avoids pnpm symlink confusion.
config.resolver.disableHierarchicalLookup = true;

module.exports = config;
