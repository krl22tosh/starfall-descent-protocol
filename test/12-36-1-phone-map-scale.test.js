'use strict';
/* 12.36.1 — Karl on 12.36.1 phone: "The map is not big enough on the
 * phone app, the new ships sprites are huge." Root causes: resize()
 * sizing was guarded by !view.centered but render() centerOn() ran
 * first, sticking hex size at the 40px initial value; ship radius was
 * 0.52 * 1.22 = 0.63x hex before per-class scale. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ART = require('../public/art');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

test('phone default hex fills a 412x915 phone (was stuck at 40)', () => {
  const s = ART.phoneDefaultHexSize(412, 915);
  assert.ok(s >= 52 && s <= 58, `hex radius ${s}`);
  assert.ok(Math.sqrt(3) * s >= 90, 'hex width >= 90 CSS px');
  /* landscape phone still sane, tiny screens floored */
  assert.ok(ART.phoneDefaultHexSize(915, 412) >= 40);
  assert.equal(ART.phoneDefaultHexSize(200, 300), 34);
});

test('phone ship sprites scaled to hex, not couch-huge', () => {
  const s = ART.phoneDefaultHexSize(412, 915);
  const hexW = Math.sqrt(3) * s;
  const dia = scale => 2 * ART.phoneUnitRadius(s) * scale;
  assert.ok(dia(1) / hexW < 0.5, `destroyer ${dia(1)} vs hex ${hexW}`);
  assert.ok(dia(0.78) < dia(1) && dia(1) < dia(1.55), 'class order kept');
  assert.ok(dia(1.9) < hexW, 'even leviathan fits its hex width');
  /* TV couch LOD untouched: 14px minimum model still in art.js */
  const lod = ART.unitLod(ART.unitArt({ type: 'destroyer', owner: 'terran' }), 2, 20, 1);
  assert.ok(lod.devicePx >= 14);
});

test('play.js wires phone sizing once, zoom ceiling raised', () => {
  const play = read('public/play.js');
  assert.match(play, /!view\.sized/);
  assert.match(play, /ART\.phoneDefaultHexSize\(CW, CH\)/);
  assert.match(play, /ART\.phoneUnitRadius\(s\)/);
  assert.match(play, /drawShipModel\(g,p\.x,p\.y,s,/);
  assert.ok(!play.includes('s*1.22'), 'old 1.22x sprite inflation gone');
  assert.equal(ART.PHONE_MAX_HEX, 96);
});

test('expedition intro lives under INTEL, not above the map', () => {
  const html = read('public/play.html');
  const intel = html.indexOf('id="tab-log"');
  const block = html.indexOf('id="expeditionStart"');
  assert.ok(intel > -1 && block > intel, 'expedition block inside tab-log');
  assert.ok(block < html.indexOf('id="galacticIntel"'), 'first thing in Intel');
  assert.match(html, /YOUR EXPEDITION · NO CITY YET/);
});

test('version 12.38.0 server + both apps', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.38.0');
  for (const mod of ['android', 'androidtv']) {
    const gradle = read(`${mod}/app/build.gradle`);
    assert.match(gradle, /versionCode 12380/, mod);
    assert.match(gradle, /versionName '12\.38\.0'/, mod);
  }
});
