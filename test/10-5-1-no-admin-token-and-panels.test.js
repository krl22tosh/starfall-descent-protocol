'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

test('STARFALL GM HTTP and Socket.IO controls are open without an app token', () => {
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  const gm = fs.readFileSync(path.join(root, 'public/gm.html'), 'utf8');
  assert.doesNotMatch(server, /STARFALL_ADMIN_TOKEN|admin:authenticate|validAdminToken|requireAdmin|socket\.data\.isAdmin/);
  assert.doesNotMatch(gm, /adminLogin|adminToken|starfallAdminToken|Authorization.*Bearer/);
  assert.match(gm, /loadGalaxyOptions\(\)/);
  assert.match(server, /app\.get\('\/api\/admin\/state'/);
  assert.match(server, /app\.post\('\/api\/admin\/action'/);
});

test('Home Assistant STARFALL integration configures by server URL only', () => {
  const flow = fs.readFileSync(path.join(root, 'custom_components/starfall/config_flow.py'), 'utf8');
  const coordinator = fs.readFileSync(path.join(root, 'custom_components/starfall/coordinator.py'), 'utf8');
  const strings = fs.readFileSync(path.join(root, 'custom_components/starfall/strings.json'), 'utf8');
  assert.doesNotMatch(flow + coordinator + strings, /CONF_TOKEN|Authorization.*Bearer|invalid_auth/i);
  assert.match(flow, /CONF_URL/);
  assert.match(coordinator, /\/api\/admin\/state/);
});

test('Empire subtabs activate the correct panels and heavy screens are not rebuilt while map is active', () => {
  const js = fs.readFileSync(path.join(root, 'public/play.js'), 'utf8');
  assert.match(js, /panel\.classList\.toggle\('empire-active', active\)/);
  assert.match(js, /research: 'empireResearchPanel'/);
  assert.match(js, /cities: 'empireColoniesPanel'/);
  assert.match(js, /if \(lastTab === 'empire'\) \{ try \{ renderResearchPanel\(\)/);
  assert.match(js, /document\.addEventListener\('click',[\s\S]*?activateMainTab\(button\.dataset\.tab\)/);
  assert.match(js, /if \(lastTab === 'log'\)/);
});
