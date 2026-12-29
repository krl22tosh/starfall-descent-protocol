/* 12.36.3 — Karl tablet report: (1) Command & Orders drawer lost its
   exit X above 650px on app/mobile surfaces; (2) advisor demanded
   ENGAGE for an enemy fog withheld from the client. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const Advisor = require('../advisor');

test('drawer close X visible on app + mobile surfaces at any width, 44px', () => {
  for (const [file, surface] of [['public/play-ui.css', 'app'], ['public/mobile.css', 'mobile']]) {
    const css = read(file);
    assert.match(css, new RegExp(`html\\[data-surface="${surface}"\\] \\.rail-heading \\.rail-close\\{display:flex;[^}]*min-width:44px[^}]*min-height:44px`),
      `${file} must show 44px rail-close on ${surface} surface`);
  }
  const html = read('public/play.html');
  assert.equal((html.match(/class="rail-close"/g) || []).length, 2, 'both rails carry a close X');
  assert.match(html, /querySelectorAll\('\.rail-close'\)/, 'close X wired');
});

const base = foe => ({
  g: { turn: 20, tiles: {}, colonies: [{ id: 'c1', ownerPid: 'p1', name: 'Home', q: 0, r: 0, buildings: [], pop: 2 }],
    fleets: [
      { id: 'u1', owner: 'terran', playerId: 'p1', name: 'Flagship', q: 10, r: 10, hp: 50, atk: 8, vision: 2, mp: 3, orders: {} },
      foe],
    factions: { choir: { stance: 0 }, syndicate: { stance: 3 }, helix: { stance: 0 } },
    players: [], galactic: { incoming: [] } },
  p: { id: 'p1', techs: [], civ: { resources: {} } },
});
const threat = foe => { const { g, p } = base(foe); return Advisor.recommend(g, p).find(x => x.id === 'threat'); };

test('no ENGAGE for fog-hidden enemy 3 from a vision-2 ship (Karl repro)', () => {
  assert.equal(threat({ id: 'e1', owner: 'choir', name: 'Raider', q: 13, r: 10, hp: 20, atk: 5 }), undefined);
});
test('no ENGAGE for enemy 4 from colony beyond colony vision', () => {
  assert.equal(threat({ id: 'e1', owner: 'choir', name: 'Raider', q: 4, r: 0, hp: 20, atk: 5 }), undefined);
});
test('visible hostile prompts ENGAGE with distance/direction/hex from warship', () => {
  const t = threat({ id: 'e1', owner: 'choir', name: 'Raider', q: 12, r: 10, hp: 20, atk: 5 });
  assert.ok(t && t.action === 'engage' && t.targetId === 'e1');
  assert.match(t.body, /2 sectors east of Flagship \(hex 12,10\)/);
});
test('neutral syndicate, cloaked and dormant contacts never prompt ENGAGE', () => {
  assert.equal(threat({ id: 'e1', owner: 'syndicate', name: 'Trader', q: 11, r: 10, hp: 20, atk: 5 }), undefined);
  assert.equal(threat({ id: 'e1', owner: 'choir', name: 'Ghost', q: 11, r: 10, hp: 20, atk: 5, cloak: 1 }), undefined);
  assert.equal(threat({ id: 'e1', owner: 'choir', name: 'Sleeper', q: 11, r: 10, hp: 20, atk: 5, dormant: true }), undefined);
  const war = threat({ id: 'e1', owner: 'helix', name: 'Helix Raider', q: 11, r: 10, hp: 20, atk: 5 });
  assert.ok(war && war.action === 'engage', 'at-war helix still prompts');
});

test('version 12.37.0 server + both apps', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.37.0');
  for (const f of ['android/app/build.gradle', 'androidtv/app/build.gradle']) {
    assert.match(read(f), /versionName '12\.37\.0'/);
    assert.match(read(f), /versionCode 12370/);
  }
});
