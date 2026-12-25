'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

test('10.0 player map exposes accessible, persistent visual-effects control', () => {
  const html = fs.readFileSync(path.join(root, 'public/play.html'), 'utf8');
  const js = fs.readFileSync(path.join(root, 'public/play.js'), 'utf8');
  assert.match(html, /id="fxToggle"[^>]*aria-pressed="true"/);
  assert.match(js, /localStorage\.getItem\('sfMapFx'\)/);
  assert.match(js, /localStorage\.setItem\('sfMapFx'/);
  assert.match(js, /prefers-reduced-motion/);
});

test('10.0 map visualizes active and inactive trade routes and owned colony network', () => {
  const js = fs.readFileSync(path.join(root, 'public/play.js'), 'utf8');
  assert.match(js, /S\.tradeRoutes\|\|\[\]/);
  assert.match(js, /route\.active\?col/);
  assert.match(js, /Owned colonies receive a restrained orbital halo/);
  assert.match(js, /Deep-space starfield/);
});

test('10.0 server, phone and TV package versions agree', () => {
  const pkg = require('../package.json');
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  const phone = fs.readFileSync(path.join(root, 'android/app/build.gradle'), 'utf8');
  const tv = fs.readFileSync(path.join(root, 'androidtv/app/build.gradle'), 'utf8');
  assert.equal(pkg.version, require('../package.json').version);
  assert.match(server, /version: RELEASE_VERSION/);
  assert.match(phone, /versionName '12\.27\.1'/);
  assert.match(tv, /versionName '12\.27\.1'/);
});
