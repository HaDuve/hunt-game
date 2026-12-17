// The app shares the game's rules, renderer, story and sound code with the browser build in ../src.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const root = path.resolve(__dirname, '..');
const config = getDefaultConfig(__dirname);
config.watchFolders = [path.join(root, 'src')];
// Shared files import only each other; anything else resolves from the app's own node_modules.
config.resolver.nodeModulesPaths = [path.join(__dirname, 'node_modules')];
// Three.js once (decision 124): gl3d.ts loads it with require() and the shared renderer with import, and three's
// package exports hand those two different builds (three.cjs and three.module.js); the root's own copy in ../node_modules
// would be a third. Point every 'three' at the app's ES module build so the bundle has a single Three.js.
const threeModule = path.join(__dirname, 'node_modules/three/build/three.module.js');
config.resolver.resolveRequest = (ctx, name, platform) =>
  name === 'three' ? { type: 'sourceFile', filePath: threeModule } : ctx.resolveRequest(ctx, name, platform);
module.exports = config;
