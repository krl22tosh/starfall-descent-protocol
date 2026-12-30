'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const { createMcp, sanitize } = require('../mcp/starfall-mcp');

const fakeState = {
  ok: true, version: '12.38.2',
  state: {
    turn: 12, phase: 'play', paused: false, name: 'Test Galaxy', objective: 'Survive',
    players: [{ id: 'p1', name: 'Karl', class: 'Builder', level: 3, ready: true, token: 'SECRET-TOKEN', privateToken: 'SECRET2' }],
    fleets: [
      { id: 'f1', owner: 'terran', name: 'Flagship', hp: 100, maxHp: 100, q: 1, r: 2, playerId: 'p1' },
      { id: 'f2', owner: 'choir', name: 'Drone', hp: 20, maxHp: 20, q: 3, r: 4 },
    ],
    colonies: [{ id: 'c1', name: 'Kestrel 6', ownerPid: 'p1', q: 1, r: 2, hp: 200, buildings: ['lab'] }],
    strongholds: [{}], doom: { turn: 40, spawned: false }, log: ['hello', 'world'],
  },
};

function fakeFetch(url) {
  const body = url.endsWith('/healthz') ? { ok: true, version: '12.38.2' }
    : url.endsWith('/api/telemetry') ? { cycles: 3 }
    : url.endsWith('/api/admin/galaxy/options') ? { maps: [{ id: 'expanse' }], forces: [], victories: [], events: [] }
    : fakeState;
  return Promise.resolve({ ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(body)) });
}

const call = (mcp, name, args = {}) => mcp.handleRpc({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
const resultOf = async (mcp, name, args) => {
  const r = await call(mcp, name, args);
  assert.equal(r.result.isError, false, r.result.content[0].text);
  return r.result.structuredContent;
};

test('mcp initialize + tools/list schemas', async () => {
  const mcp = createMcp({ fetch: fakeFetch, env: {} });
  const init = await mcp.handleRpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } });
  assert.equal(init.result.serverInfo.name, 'starfall-mcp');
  const list = await mcp.handleRpc({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
  const names = list.result.tools.map(t => t.name);
  for (const expected of ['get_server_status', 'get_game_state', 'list_players', 'list_factions', 'list_fleets', 'list_planets', 'balance_report', 'recent_events', 'list_scenarios', 'run_simulation', 'spawn_test_scenario', 'apply_balance_tweak', 'restart_server']) {
    assert.ok(names.includes(expected), `missing tool ${expected}`);
  }
  for (const t of list.result.tools) {
    assert.equal(t.inputSchema.type, 'object', t.name);
    assert.ok(t.description.length > 10, t.name);
  }
});

test('read tools sanitize tokens out of live state', async () => {
  const mcp = createMcp({ fetch: fakeFetch, env: {} });
  const state = await resultOf(mcp, 'get_game_state');
  assert.equal(state.turn, 12);
  assert.equal(state.counts.hostilesAlive, 1);
  assert.ok(!JSON.stringify(state).includes('SECRET'), 'token leaked');
  const players = await resultOf(mcp, 'list_players');
  assert.equal(players[0].name, 'Karl');
  assert.ok(!JSON.stringify(players).includes('SECRET'));
  assert.deepEqual(sanitize({ a: { apiKey: 'x', keep: 1 } }), { a: { keep: 1 } });
});

test('balance_report + list_scenarios + recent_events', async () => {
  const mcp = createMcp({ fetch: fakeFetch, env: {} });
  const bal = await resultOf(mcp, 'balance_report', { section: 'units' });
  assert.ok(bal.units.drone.hp > 0);
  assert.equal(bal.overlayActive, false);
  const scen = await resultOf(mcp, 'list_scenarios');
  assert.equal(scen.maps[0].id, 'expanse');
  const ev = await resultOf(mcp, 'recent_events', { limit: 1 });
  assert.deepEqual(ev.log, ['world']);
});

test('run_simulation is isolated and advances', async () => {
  const mcp = createMcp({ fetch: fakeFetch, env: {} });
  const sim = await resultOf(mcp, 'run_simulation', { seed: 42, cycles: 5, bots: 2 });
  assert.equal(sim.isolated, true);
  assert.ok(sim.cyclesAdvanced >= 1, JSON.stringify(sim));
  assert.deepEqual(sim.problems, []);
});

test('write tools denied by default, wrong token, and missing confirm', async () => {
  const off = createMcp({ fetch: fakeFetch, env: {} });
  let r = await call(off, 'spawn_test_scenario', { confirm: true, adminToken: 'x' });
  assert.equal(r.result.isError, true);
  assert.match(r.result.content[0].text, /disabled/);

  const env = { STARFALL_MCP_ENABLE_WRITES: '1', STARFALL_MCP_ADMIN_TOKEN: 'correct-horse' };
  const on = createMcp({ fetch: fakeFetch, env });
  r = await call(on, 'spawn_test_scenario', { confirm: true, adminToken: 'wrong' });
  assert.match(r.result.content[0].text, /mismatch/);
  r = await call(on, 'spawn_test_scenario', { adminToken: 'correct-horse' });
  assert.match(r.result.content[0].text, /confirm/);
  r = await call(on, 'restart_server', { confirm: true, adminToken: 'correct-horse' });
  assert.match(r.result.content[0].text, /not configured/);
});

test('gated writes touch test session + overlay only', async () => {
  const env = { STARFALL_MCP_ENABLE_WRITES: '1', STARFALL_MCP_ADMIN_TOKEN: 'correct-horse' };
  const mcp = createMcp({ fetch: fakeFetch, env });
  const gate = { confirm: true, adminToken: 'correct-horse' };
  const spawned = await resultOf(mcp, 'spawn_test_scenario', { seed: 7, bots: 2, ...gate });
  assert.equal(spawned.testSession, true);
  const tweak = await resultOf(mcp, 'apply_balance_tweak', { unitId: 'drone', stat: 'hp', value: 999, ...gate });
  assert.equal(tweak.overlay['unit:drone'].hp, 999);
  const bal = await resultOf(mcp, 'balance_report', { section: 'units' });
  assert.equal(bal.units.drone.hp, 999);
  assert.equal(bal.overlayActive, true);
  const E = require('../engine');
  assert.notEqual(E.UNITS.drone.hp, 999, 'live engine stats mutated');
});

test('http auth fails closed without token and rejects bad bearer', async () => {
  const noToken = createMcp({ fetch: fakeFetch, env: {} });
  assert.equal(noToken.checkHttpAuth({ headers: { authorization: 'Bearer anything' } }), false);
  const withToken = createMcp({ fetch: fakeFetch, env: { STARFALL_MCP_TOKEN: 's3cret-token' } });
  assert.equal(withToken.checkHttpAuth({ headers: {} }), false);
  assert.equal(withToken.checkHttpAuth({ headers: { authorization: 'Bearer nope' } }), false);
  assert.equal(withToken.checkHttpAuth({ headers: { authorization: 'Bearer s3cret-token' } }), true);
});

test('http transport end-to-end against a test game server', async () => {
  // fake game server
  const game = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(req.url === '/healthz' ? { ok: true, version: '12.38.2' } : fakeState));
  });
  await new Promise(r => game.listen(0, '127.0.0.1', r));
  const gamePort = game.address().port;
  const { spawn } = require('child_process');
  const mcpProc = spawn(process.execPath, ['mcp/server.js', '--http'], {
    cwd: require('path').join(__dirname, '..'),
    env: { ...process.env, STARFALL_URL: `http://127.0.0.1:${gamePort}`, STARFALL_MCP_TOKEN: 'test-bearer', STARFALL_MCP_PORT: '0', STARFALL_MCP_HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  // port 0 not reported by server; use a fixed probe port instead
  mcpProc.kill();
  const port = 18091;
  const proc2 = spawn(process.execPath, ['mcp/server.js', '--http'], {
    cwd: require('path').join(__dirname, '..'),
    env: { ...process.env, STARFALL_URL: `http://127.0.0.1:${gamePort}`, STARFALL_MCP_TOKEN: 'test-bearer', STARFALL_MCP_PORT: String(port), STARFALL_MCP_HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    const rpc = (headers, body) => fetch(`http://127.0.0.1:${port}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
    let up = false;
    for (let i = 0; i < 50 && !up; i++) {
      try { const r = await fetch(`http://127.0.0.1:${port}/healthz`); up = r.ok; } catch (_) { await new Promise(r => setTimeout(r, 100)); }
    }
    assert.ok(up, 'mcp http did not start');
    const denied = await rpc({}, { jsonrpc: '2.0', id: 1, method: 'tools/list' });
    assert.equal(denied.status, 401);
    const ok = await rpc({ Authorization: 'Bearer test-bearer' }, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'get_server_status', arguments: {} } });
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.result.structuredContent.version, '12.38.2');
    assert.equal(body.result.structuredContent.writesEnabled, false);
  } finally {
    proc2.kill();
    game.close();
  }
});
