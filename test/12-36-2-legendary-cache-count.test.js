/* 12.36.3 — legendary salvage cache double-counted in telemetry:
   open() increments d.totals[rarity] generically, and the legendary
   branch incremented d.totals.legendary again (5 opened, total 6).
   Same bug as unique, fixed in 12.36.0. Audit: no rarity branch may
   increment its own total. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('rarity totals counted exactly once, generically', () => {
  const js = read('directives.js');
  assert.match(js, /d\.totals\.opened\+\+; d\.totals\[rarity\] = num\(d\.totals\[rarity\]\) \+ 1;/);
  for (const r of ['common', 'rare', 'epic', 'legendary', 'unique']) {
    assert.doesNotMatch(js, new RegExp(`d\\.totals\\.${r}(\\+\\+| \\+=)`), `${r} branch must not double-count`);
  }
});

test('version 12.38.0 server + both apps', () => {
  assert.equal(JSON.parse(read('package.json')).version, '12.38.0');
  for (const f of ['android/app/build.gradle', 'androidtv/app/build.gradle']) {
    assert.match(read(f), /versionName '12\.38\.0'/);
    assert.match(read(f), /versionCode 12380/);
  }
});
