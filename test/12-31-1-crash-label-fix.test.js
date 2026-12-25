'use strict';
/* 12.31.1 — captain-ship-down must not kill the server, and the TV stage
 * transform must survive black-hole tiles.
 *
 * Crash (playtest 2026-12-24, ~cycle 64): publicState dereferenced
 * fleetOf(g, p).id/.hp, but fleetOf returns undefined when a captain has
 * no living, unembarked fleet — one captain losing their last ship took
 * the whole server down mid-emit. turn.js aiContext had the same shape.
 *
 * Labels: in 12.31.0 a trailing comment on the black-hole disc line ate
 * the for-loop AND ctx.restore(), so every hole tile permanently rotated
 * and squashed the stage transform; labels then landed skewed on top of
 * each other ("ANN · SETTLE?" over system names). */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const E = require('../engine');
const T = require('../turn');

function killEveryFleet(g, p) {
  for (const f of g.fleets.filter(x => x.owner === 'terran' && x.playerId === p.id)) E.downFleet(g, f);
  assert.equal(E.fleetOf(g, p), undefined, 'precondition: no living fleet');
}

test('12.31.1 publicState survives a captain with no living fleet (fleetId null, down true)', () => {
  const g = E.createGame(1231101, [{ name: 'Karl', class: 'Vanguard' }, { name: 'Ann', class: 'Builder' }]);
  killEveryFleet(g, g.players[0]);
  let state;
  assert.doesNotThrow(() => { state = E.publicState(g); });
  const karl = state.players.find(p => p.name === 'Karl');
  assert.equal(karl.fleetId, null);
  assert.equal(karl.down, true);
  const ann = state.players.find(p => p.name === 'Ann');
  assert.ok(ann.fleetId, 'surviving captain keeps a fleetId');
  assert.equal(ann.down, false);
  assert.doesNotThrow(() => JSON.stringify(state), 'state still serializes for the socket emit');
});

test('12.31.1 aiContext survives a captain with no living fleet', () => {
  const g = E.createGame(1231102, [{ name: 'Karl', class: 'Vanguard' }]);
  killEveryFleet(g, g.players[0]);
  let ctx;
  assert.doesNotThrow(() => { ctx = T.aiContext(g); });
  assert.equal(ctx.crew[0].hp, 0);
  assert.equal(ctx.crew[0].down, true);
});

test('12.31.1 respawn with no surviving fleet fails cleanly instead of throwing TypeError', () => {
  const g = E.createGame(1231103, [{ name: 'Karl', class: 'Vanguard' }]);
  const p = g.players[0];
  killEveryFleet(g, p);
  assert.throws(() => E.act(g, p, 'respawn', {}), /No surviving fleet to respawn/);
});

test('12.31.1 black-hole disc restores the stage transform (no comment-eaten restore)', () => {
  const tv = fs.readFileSync(path.join(__dirname, '..', 'public', 'tv.js'), 'utf8');
  const hole = tv.slice(tv.indexOf("t.t === 'hole'"), tv.indexOf("t.t === 'beacon'"));
  assert.match(hole, /ctx\.save\(\); ctx\.translate\(x, y\); ctx\.rotate\(/);
  assert.match(hole, /for \(let i = 0; i < 3; i\+\+\)/);
  assert.match(hole, /ctx\.restore\(\);/);
  for (const line of hole.split('\n')) {
    const commentAt = line.indexOf('//');
    if (commentAt >= 0) assert.ok(!/ctx\.|for \(/.test(line.slice(commentAt)), `comment eats code: ${line.trim()}`);
  }
});

test('12.31.1 versions track across server and apps', () => {
  const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
  assert.equal(JSON.parse(read('package.json')).version, '12.31.1');
  for (const mod of ['android', 'androidtv']) {
    const gradle = read(`${mod}/app/build.gradle`);
    assert.match(gradle, /versionCode 12311/, mod);
    assert.match(gradle, /versionName '12\.31\.1'/, mod);
  }
});
