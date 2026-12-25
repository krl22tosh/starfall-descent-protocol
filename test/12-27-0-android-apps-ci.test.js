'use strict';
/* 12.27.0 — Karl: "check on the Android application and the Android TV app
 * and make sure they're up to date and work really well with the rest of
 * the server. Also have GitHub compile the APKs if that's possible."
 * Guards: app/server version parity, native TV auto-unlock (no remote
 * press for music/narration in the app), honest APK download routes,
 * GitHub Actions APK workflow, no hardcoded signing password. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine');
const { createTvHarness } = require('./helpers/tv-harness');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const tick = () => new Promise(r => setImmediate(r));

test('12.27.0 both apps track the server version', () => {
  const server = JSON.parse(read('package.json')).version;
  assert.equal(server, '12.32.0'); // bumped 12.28.2 TV map + phone combat; apps must track
  for (const mod of ['android', 'androidtv']) {
    const gradle = read(`${mod}/app/build.gradle`);
    assert.match(gradle, new RegExp(`versionName '${server.replace(/\./g, '\\.')}'`), `${mod} versionName matches server`);
    const code = Number(/versionCode (\d+)/.exec(gradle)[1]);
    assert.ok(code > 12091, `${mod} versionCode ${code} advances past the 12.14.0 build`);
    assert.match(gradle, /STARFALL_KEYSTORE_PATH/, `${mod} supports optional secret-based signing`);
  }
});

test('12.27.0 TV app auto-unlocks sound via the native bridge, no pill, narration speaks', async () => {
  const spoken = [];
  const native = {
    speakNarration(text) { spoken.push(text); },
    configureSubwave() {}, gameStateReady() {}, stopNarration() {}
  };
  const sfx = {
    ctx: { state: 'suspended', resume: () => Promise.resolve() },
    ready: true, unlock() { return true; }, play() {}, setVolume() {}, setFlags() {}, duck() {}, setMood() {}
  };
  const g = E.createGame(122701, [{ name: 'Ann', class: 'Vanguard' }]);
  const state = E.publicState(g);
  state.narrSeq = 5;
  state.narr = [{ id: 5, text: 'The colony endures.', kind: 'story' }];
  const h = createTvHarness(state, { sfx, native });
  assert.equal(h.bodyChild('soundPill'), null, 'no sound pill inside the TV app');
  h.sendState(state);
  h.frames(10);
  await tick();
  assert.deepEqual(spoken, ['The colony endures.'], 'narration speaks with no remote press');
});

test('12.27.0 plain browsers still get the sound pill (12.26.1 behaviour kept)', () => {
  const g = E.createGame(122702, [{ name: 'Ann', class: 'Vanguard' }]);
  const h = createTvHarness(E.publicState(g), {});
  assert.ok(h.bodyChild('soundPill'), 'pill shows without the native bridge');
});

test('12.27.0 APK download routes are honest, never redirect to a web page', () => {
  const server = read('server.js');
  assert.match(server, /serveApk\(\['public\/starfall-android\.apk', 'dist\/starfall-android\.apk'\]/);
  assert.match(server, /serveApk\(\['public\/starfall-android-tv\.apk', 'dist\/starfall-android-tv\.apk'\]/);
  assert.match(server, /status\(404\)/, 'missing APK is an honest 404');
  assert.doesNotMatch(server, /redirect\('\/tv'\)|redirect\('\/app'\)/, 'no HTML fed to installers');
  for (const readme of ['android/README.md', 'androidtv/README.md']) {
    assert.doesNotMatch(read(readme), /12\.8\.2/, `${readme} drops the fictional bundled APK claim`);
    assert.match(read(readme), /Android APKs/, `${readme} points at GitHub Actions artifacts`);
  }
});

test('12.27.0 GitHub Actions compiles both APKs', () => {
  // The Muse GitHub App lacks the workflows permission, so until Karl
  // places the file (or grants permission) the workflow ships as a docs
  // copy; accept either location so CI stays green on the PR branch.
  const wfPath = fs.existsSync(path.join(root, '.github/workflows/android-apks.yml'))
    ? '.github/workflows/android-apks.yml' : 'docs/github-android-apks-workflow.yml';
  const wf = read(wfPath);
  assert.match(wf, /workflow_dispatch/);
  assert.match(wf, /module: android\b/);
  assert.match(wf, /module: androidtv\b/);
  assert.match(wf, /assembleDebug/);
  assert.match(wf, /upload-artifact/);
  assert.match(wf, /STARFALL_KEYSTORE_BASE64/, 'optional secret signing wired');
  assert.doesNotMatch(wf, /storePassword|keyPassword\s*[:=]\s*['"][^$]/, 'no literal passwords in workflow');
});

test('12.27.0 no hardcoded signing password in build scripts', () => {
  const cli = read('scripts/build-apk-cli.sh');
  assert.match(cli, /STARFALL_KS_PASS/, 'password comes from the environment');
  assert.doesNotMatch(cli, /--ks-pass (?!")\S+/, 'no literal --ks-pass value');
  assert.doesNotMatch(cli, /VN=12\.14\.0/, 'version no longer hardcoded stale');
});

test('12.27.0 install script targets Shield + projector, server stays .182', () => {
  const ps1 = read('scripts/install-tv-apks.ps1');
  assert.match(ps1, /192\.168\.1\.180:5555/, 'Shield ADB');
  assert.match(ps1, /192\.168\.1\.138:5555/, 'projector ADB');
  assert.match(ps1, /http:\/\/192\.168\.1\.182:8090/, 'server address in-app');
  assert.match(ps1, /INSTALL_FAILED_UPDATE_INCOMPATIBLE/, 'signature mismatch handled explicitly');
  assert.match(ps1, /am start -n "\$Package\/\.MainActivity"/, 'launches the TV app');
});
