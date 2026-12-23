const { getDefaultConfig } = require('expo/metro-config');
const { resolve } = require('node:path');

const config = getDefaultConfig(__dirname);
const root = resolve(__dirname, '../..');

config.watchFolders = [resolve(root, 'packages/core')];
config.resolver.extraNodeModules = { '@ckasa/core': resolve(root, 'packages/core') };
// The app has its own node_modules on purpose: the web apps' React must never end up in the phone build.
const webModules = new RegExp(`^${resolve(root, 'node_modules').replace(/[/\\.]/g, '[/\\\\.]')}[/\\\\]`);
config.resolver.blockList = [].concat(config.resolver.blockList ?? [], webModules);
module.exports = config;
