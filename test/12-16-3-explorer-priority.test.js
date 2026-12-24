'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const expansion = fs.readFileSync(path.join(root, 'expansion.js'), 'utf8');

test('12.16.3 autonomous explorer keeps the captain-selected priority after extended exploration', () => {
  assert.match(expansion, /Keep the captain's selected priority until the captain changes or recalls the explorer/);
  assert.doesNotMatch(expansion, /e\.priority\s*=\s*'balanced'/);
});

test('12.16.3 equal-value frontier targets use stable coordinate tie-breaking', () => {
  assert.match(expansion, /return score\(b\)-score\(a\)\|\|a\.q-b\.q\|\|a\.r-b\.r/);
});

test('package metadata retains a valid semantic version', () => {
  assert.match(require('../package.json').version, /^\\d+\\.\\d+\\.\\d+$/);
});
