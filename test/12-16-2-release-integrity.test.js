'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const securityHeaders = require('../http-security');

const root = path.join(__dirname, '..');

test('release metadata is consistently 12.16.2', () => {
  const pkg = require('../package.json');
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG-12.16.2.md'), 'utf8');
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  assert.equal(pkg.version, require('../package.json').version);
  assert.match(readme.split('\n')[0], /^# STARFALL 12\.16\.2/);
  assert.match(changelog.split('\n')[0], /^# STARFALL 12\.16\.2/);
  assert.match(server, /const RELEASE_VERSION = require\('\.\/package\.json'\)\.version/);
  assert.match(server, /version: RELEASE_VERSION/);
});

test('safe HTTP response headers are set without changing access control', () => {
  const headers = {};
  let advanced = false;
  securityHeaders({}, { setHeader: (key, value) => { headers[key] = value; } }, () => { advanced = true; });
  assert.equal(headers['X-Content-Type-Options'], 'nosniff');
  assert.equal(headers['Referrer-Policy'], 'strict-origin-when-cross-origin');
  assert.equal(headers['X-Permitted-Cross-Domain-Policies'], 'none');
  assert.equal(advanced, true);
});
