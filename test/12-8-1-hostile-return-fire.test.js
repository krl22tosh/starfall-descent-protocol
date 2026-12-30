'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine');
const Battle = require('../battle');

test('12.8.2 a hostile that destroys a player ship in a tactical round does not crash the round', () => {
  const g = E.createGame(128101, [{ name: 'Battle Captain', class: 'Vanguard' }]);
  const p = g.players[0];
  const lead = g.fleets.find(f => f.owner === 'terran' && f.playerId === p.id);
  const foe = { ...lead, id: 'test-hostile', owner: 'choir', playerId: null, name: 'Choir Raider', q: lead.q + 1, r: lead.r, hp: 80, maxHp: 80, shield: 0, maxShield: 0, atk: 20 };
  g.fleets.push(foe);
  const b = Battle.start(g, p.id, lead.id);
  const crew = b.units.find(u => u.side === 'crew' && u.ownerPid === p.id);
  b.units = b.units.filter(u => u.side !== 'crew' || u === crew); // isolate one ship so its loss ends the encounter
  const hostile = b.units.find(u => u.side === 'hostile');
  crew.hp = 1; crew.shield = 0; crew.armor = 0; crew.x = 5; crew.y = 5; hostile.x = 6; hostile.y = 5; hostile.atk = 30; hostile.range = 3;
  b.terrain = [];
  assert.doesNotThrow(() => Battle.command(g, p.id, { type: 'brace' }));
  assert.equal(crew.hp, 0, 'the player ship should be destroyed by return fire');
  assert.equal(b.status, 'complete');
  assert.equal(b.result, 'defeat');
});

test('12.8.2 Android APK routes exist; 12.27.0 they fail honestly instead of redirecting to HTML', () => {
  const fs = require('node:fs'), path = require('node:path');
  const root = path.join(__dirname, '..');
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.match(server, /get-android-app/);
  assert.match(server, /get-android-tv-app/);
  // APKs are build artifacts (GitHub Actions), not committed to source control.
  // 12.27.0: when no APK is dropped in, the endpoints return an honest 404
  // pointing at the Actions artifacts — redirecting to /app or /tv fed HTML
  // to installers expecting an APK.
  assert.match(server, /if \(fs\.existsSync\(apk\)\) return res\.download\(apk/);
  assert.match(server, /status\(404\)/);
  assert.doesNotMatch(server, /return res\.redirect\('\/(app|tv)'\)/);
  assert.ok(fs.existsSync(path.join(root, 'android/app/src/main/AndroidManifest.xml')));
  assert.ok(fs.existsSync(path.join(root, 'androidtv/app/src/main/AndroidManifest.xml')));
  const tvSrc = fs.readFileSync(path.join(root, 'androidtv/app/src/main/java/com/starfalldescent/tv/MainActivity.java'), 'utf8');
  assert.doesNotMatch(tvSrc, /androidx\.media3/, 'TV app must build without third-party downloads');
  assert.match(tvSrc, /__tvBack/, 'Back escapes in-page focus first (12.39.0 minimap trap)'); assert.match(tvSrc, /else super\.onBackPressed\(\)/, 'Back on the setup screen must exit the app');
});
