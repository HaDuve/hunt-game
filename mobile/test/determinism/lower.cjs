// Lowers classes, let/const and friends so the old Hermes CLI on npm can run the bundle.
const path = require('path');
const nm = path.join(process.cwd(), 'node_modules');
const babel = require(path.join(nm, '@babel/core'));
const fs = require('fs');
const p = (n) => require.resolve(path.join(nm, '@babel/plugin-transform-' + n));
const out = babel.transformSync(fs.readFileSync(process.argv[2], 'utf8'), {
  babelrc: false, configFile: false, compact: true,
  plugins: ['class-properties', 'classes', 'block-scoping', 'for-of', 'spread', 'arrow-functions'].filter((n) => { try { p(n); return true; } catch { return false; } }).map(p),
});
fs.writeFileSync(process.argv[3], out.code);
