// Can this version go out over the air, or does it need a new store build?
//   node scripts/native-changes.mjs        prints one line per platform: "ios: ota" or "ios: build (<what changed>)"
// Compares Expo's fingerprint of this checkout with the newest finished production build. Needs EXPO_TOKEN and `npm ci`.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';

const run = promisify(execFile);
/** Parts of the fingerprint that don't reach the native app. */
const HARMLESS = new Set(['packageJson:scripts']);
const version = JSON.parse(readFileSync('app.json', 'utf8')).expo.version;

async function eas(...args) {
  const { stdout } = await run('npx', ['-y', 'eas-cli@latest', ...args, '--json', '--non-interactive'], { maxBuffer: 1 << 28 });
  return JSON.parse(stdout.slice(stdout.search(/^[[{]/m))); // a note about environment variables can come first
}
const parts = (fingerprint) => new Map(fingerprint.sources.map((s) => [s.filePath ?? s.id, s.hash]));

async function check(platform) {
  const [build] = await eas('build:list', '--platform', platform, '--build-profile', 'production', '--status', 'finished', '--limit', '1');
  if (!build) return `${platform}: build (there is none yet)`;
  const name = `build ${build.appBuildVersion}`;
  if (build.appVersion !== version) return `${platform}: build (version ${build.appVersion} → ${version} since ${name})`;
  const { fingerprint1, fingerprint2 } = await eas('fingerprint:compare', '--build-id', build.id, '--environment', 'production');
  const [then, now] = [parts(fingerprint1), parts(fingerprint2)];
  const changed = [...new Set([...then.keys(), ...now.keys()])].filter((k) => then.get(k) !== now.get(k) && !HARMLESS.has(k));
  return changed.length ? `${platform}: build (${changed.join(', ')} changed since ${name})` : `${platform}: ota (nothing native since ${name})`;
}

for (const line of await Promise.all(['ios', 'android'].map(check))) console.log(line);
