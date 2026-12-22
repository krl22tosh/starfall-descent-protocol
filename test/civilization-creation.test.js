const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine');

test('8.3 captain creation UI exposes civilization choices and SPECIAL', () => {
  const html = fs.readFileSync(path.join(__dirname, '../public/play.html'), 'utf8');
  const js = fs.readFileSync(path.join(__dirname, '../public/play.js'), 'utf8');
  assert.match(html, /id="civCreator"/);
  for (const label of ['species','origin','government','doctrine','homeworld','trait','flaw','perk']) assert.match(js, new RegExp(`${label}:\\[`));
  assert.match(js, /data-attr/);
  assert.match(js, /ALLOCATE ALL ATTRIBUTE POINTS/);
});

test('8.3 civilization profile persists and founding choices affect opening resources', () => {
  const g = E.createGame(830001);
  const p = E.addPlayer(g, 'Founders', 'Vanguard', { civ: { name: 'Aurora Compact', profile: {
    species: 'Aquatic', origin: 'Scientific Expedition', government: 'Technocracy', doctrine: 'Artificial Intelligence', homeworld: 'Oceanic', trait: 'Technologists', flaw: 'Isolationist', perk: 'Scientific Renaissance',
    attributes: { STR:4, PER:5, END:4, CHA:4, INT:8, AGI:7, LCK:4, WIL:4 }
  } } });
  assert.equal(p.civ.name, 'Aurora Compact');
  assert.equal(p.civ.profile.species, 'Aquatic');
  assert.equal(p.civ.profile.government, 'Technocracy');
  assert.equal(p.civ.profile.homeworld, 'Oceanic');
  assert.equal(p.civ.policy, 'research');
  assert.equal(p.civ.resources.research, 58);
  assert.equal(p.civ.resources.crystals, 77);
  assert.equal(Object.values(p.civ.profile.attributes).reduce((n,v)=>n+v-4,0), 8);
  const state = E.publicState(g);
  assert.equal(state.players[0].civ.profile.doctrine, 'Artificial Intelligence');
});

test('8.3 civilization SPECIAL attributes are clamped to the shared eight-point budget server-side', () => {
  const g = E.createGame(830002);
  const p = E.addPlayer(g, 'Overbudget', 'Scout', { civ: { profile: { attributes: { STR:10,PER:10,END:10,CHA:10,INT:10,AGI:10,LCK:10,WIL:10 } } } });
  assert.equal(Object.values(p.civ.profile.attributes).reduce((n,v)=>n+v-4,0), 8);
  assert.ok(Object.values(p.civ.profile.attributes).every(v=>v>=1&&v<=10));
});
