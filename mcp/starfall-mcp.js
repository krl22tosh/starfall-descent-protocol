'use strict';
/* STARFALL MCP server core.
 *
 * Read-first Model Context Protocol access for agents (Muse, Hermes,
 * LiteLLM MCP clients). Zero new dependencies: speaks MCP JSON-RPC 2.0
 * (initialize / ping / tools/list / tools/call) over stdio or streamable
 * HTTP (POST /mcp).
 *
 * Security model (homelab audit lesson: never unauthenticated LAN MCP):
 *  - HTTP transport REQUIRES `Authorization: Bearer $STARFALL_MCP_TOKEN`.
 *    No token configured => every HTTP request is refused (fail closed).
 *  - Binds 127.0.0.1 by default; set STARFALL_MCP_HOST to a LAN/Tailscale
 *    address explicitly. Never port-forward this.
 *  - stdio transport is local-process trust (the agent that spawned it).
 *  - Write tools are disabled unless STARFALL_MCP_ENABLE_WRITES=1 AND the
 *    caller passes confirm:true AND adminToken matches
 *    STARFALL_MCP_ADMIN_TOKEN. Writes only ever touch an isolated
 *    in-process test session, never Karl's live campaign.
 *  - All live-state output is sanitized: token/secret/password keys are
 *    stripped recursively before anything leaves this process.
 */
const crypto = require('crypto');

const PROTOCOL_VERSION = '2025-03-26';
const SERVER_INFO = { name: 'starfall-mcp', version: '1.0.0' };

function sanitize(value, depth = 0) {
  if (depth > 12 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.slice(0, 500).map(v => sanitize(v, depth + 1));
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (/token|secret|password|passwd|api[-_]?key|authorization/i.test(k)) continue;
    out[k] = sanitize(v, depth + 1);
  }
  return out;
}

function timingSafeEqualStr(a, b) {
  const ba = Buffer.from(String(a || '')), bb = Buffer.from(String(b || ''));
  if (!ba.length || ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function createMcp(opts = {}) {
  const env = opts.env || process.env;
  const baseUrl = (opts.baseUrl || env.STARFALL_URL || 'http://127.0.0.1:8090').replace(/\/$/, '');
  const fetchFn = opts.fetch || globalThis.fetch;
  const engine = opts.engine || (() => require('../engine'))();
  const turn = opts.turn || (() => { try { return require('../turn'); } catch (_) { return null; } })();
  const galaxy = opts.galaxy || (() => { try { return require('../galaxy'); } catch (_) { return null; } })();
  const writesEnabled = () => env.STARFALL_MCP_ENABLE_WRITES === '1';
  let testSession = null; // isolated namespace; never the live campaign
  const balanceOverlay = {}; // test-session-only stat tweaks

  async function liveJson(pathname) {
    const res = await fetchFn(baseUrl + pathname, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`STARFALL server ${pathname} -> HTTP ${res.status}`);
    return sanitize(await res.json());
  }

  function summarizeState(state) {
    const s = state && state.state ? state.state : state || {};
    const fleets = Array.isArray(s.fleets) ? s.fleets : [];
    const colonies = Array.isArray(s.colonies) ? s.colonies : [];
    const players = Array.isArray(s.players) ? s.players : [];
    return sanitize({
      turn: s.turn, phase: s.phase, paused: s.paused, victory: s.victory || null,
      name: s.name, objective: s.objective || null, headline: s.headline || null,
      players: players.map(p => ({ id: p.id, name: p.name, class: p.class, level: p.level, ready: p.ready })),
      counts: {
        players: players.length,
        fleetsAlive: fleets.filter(f => f.hp > 0).length,
        hostilesAlive: fleets.filter(f => f.hp > 0 && f.owner !== 'terran').length,
        colonies: colonies.length,
        strongholds: Array.isArray(s.strongholds) ? s.strongholds.length : 0,
      },
      doom: s.doom ? { turn: s.doom.turn, spawned: !!s.doom.spawned } : null,
      recentLog: (Array.isArray(s.log) ? s.log : []).slice(-10),
    });
  }

  function requireWriteGate(args) {
    if (!writesEnabled()) throw new Error('Write tools disabled: set STARFALL_MCP_ENABLE_WRITES=1 on the MCP server to enable (test session only).');
    if (!env.STARFALL_MCP_ADMIN_TOKEN) throw new Error('Write tools disabled: STARFALL_MCP_ADMIN_TOKEN is not configured.');
    if (!timingSafeEqualStr(args && args.adminToken, env.STARFALL_MCP_ADMIN_TOKEN)) throw new Error('Write denied: adminToken mismatch.');
    if (!args || args.confirm !== true) throw new Error('Write denied: pass confirm:true to acknowledge this touches the isolated test session only.');
  }

  const tools = [
    {
      name: 'get_server_status', description: 'STARFALL server health, version, and MCP write-gate status.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      handler: async () => ({ ...(await liveJson('/healthz')), baseUrl, writesEnabled: writesEnabled(), testSessionActive: !!testSession }),
    },
    {
      name: 'get_game_state', description: 'Sanitized summary of the live campaign (turn, phase, players, fleet/colony counts, recent log). No tokens, no private player data.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      handler: async () => summarizeState(await liveJson('/api/broadcast/state')),
    },
    {
      name: 'list_players', description: 'Captains in the live campaign (id, name, class, level).',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      handler: async () => summarizeState(await liveJson('/api/broadcast/state')).players,
    },
    {
      name: 'list_factions', description: 'Faction definitions from the engine (id, name) plus live hostile counts by owner.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      handler: async () => {
        const state = await liveJson('/api/broadcast/state');
        const s = state.state || state;
        const byOwner = {};
        for (const f of (s.fleets || [])) if (f.hp > 0) byOwner[f.owner] = (byOwner[f.owner] || 0) + 1;
        return sanitize({ factions: engine.FACTIONS || {}, fleetsAliveByOwner: byOwner });
      },
    },
    {
      name: 'list_fleets', description: 'Live fleets (id, owner, name, hp, position). Optional owner filter, capped output.',
      inputSchema: { type: 'object', properties: { owner: { type: 'string' }, limit: { type: 'integer', minimum: 1, maximum: 200 } }, additionalProperties: false },
      handler: async (args = {}) => {
        const state = await liveJson('/api/broadcast/state');
        const s = state.state || state;
        const limit = Math.min(200, Math.max(1, args.limit || 50));
        return (s.fleets || []).filter(f => !args.owner || f.owner === args.owner).slice(0, limit)
          .map(f => sanitize({ id: f.id, owner: f.owner, name: f.name, kind: f.kind, hp: f.hp, maxHp: f.maxHp, q: f.q, r: f.r, playerId: f.playerId || null }));
      },
    },
    {
      name: 'list_planets', description: 'Live colonies/planets (id, name, owner, position, buildings count).',
      inputSchema: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 200 } }, additionalProperties: false },
      handler: async (args = {}) => {
        const state = await liveJson('/api/broadcast/state');
        const s = state.state || state;
        const limit = Math.min(200, Math.max(1, args.limit || 50));
        return (s.colonies || []).slice(0, limit).map(c => sanitize({
          id: c.id, name: c.name, ownerPid: c.ownerPid, q: c.q, r: c.r, hp: c.hp,
          buildings: Array.isArray(c.buildings) ? c.buildings.length : 0, tier: c.tier || null,
        }));
      },
    },
    {
      name: 'balance_report', description: 'Unit and building stat tables from the engine, with any test-session balance overlay applied and marked.',
      inputSchema: { type: 'object', properties: { section: { type: 'string', enum: ['units', 'buildings', 'all'] } }, additionalProperties: false },
      handler: async (args = {}) => {
        const section = args.section || 'all';
        const units = {};
        for (const [id, u] of Object.entries(engine.UNITS || {})) units[id] = { ...u, ...(balanceOverlay[`unit:${id}`] || {}) };
        const out = { overlayActive: Object.keys(balanceOverlay).length > 0, overlay: balanceOverlay };
        if (section !== 'buildings') out.units = units;
        if (section !== 'units') out.buildings = engine.BUILD || {};
        return sanitize(out);
      },
    },
    {
      name: 'recent_events', description: 'Recent live campaign log lines and telemetry summary.',
      inputSchema: { type: 'object', properties: { limit: { type: 'integer', minimum: 1, maximum: 100 } }, additionalProperties: false },
      handler: async (args = {}) => {
        const state = await liveJson('/api/broadcast/state');
        const s = state.state || state;
        const limit = Math.min(100, Math.max(1, args.limit || 25));
        let telemetry = null;
        try { telemetry = await liveJson('/api/telemetry'); } catch (_) { /* telemetry optional */ }
        return sanitize({ log: (s.log || []).slice(-limit), telemetry });
      },
    },
    {
      name: 'list_scenarios', description: 'Galaxy scenario options (maps, forces, victories, events) from the live server.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      handler: async () => {
        try { return await liveJson('/api/admin/galaxy/options'); }
        catch (_) {
          if (!galaxy) throw new Error('Scenario options unavailable from server and galaxy module.');
          return sanitize({ maps: galaxy.MAPS, forces: galaxy.FORCES, victories: galaxy.VICTORIES, events: galaxy.EVENTS });
        }
      },
    },
    {
      name: 'run_simulation', description: 'Headless balance check: creates an isolated engine game (never the live campaign), advances N cycles with no player input, reports invariants. Bounded cycles/bots.',
      inputSchema: {
        type: 'object',
        properties: {
          seed: { type: 'integer' }, cycles: { type: 'integer', minimum: 1, maximum: 60 },
          bots: { type: 'integer', minimum: 1, maximum: 4 },
        }, additionalProperties: false,
      },
      handler: async (args = {}) => {
        const cycles = Math.min(60, Math.max(1, args.cycles || 20));
        const bots = Math.min(4, Math.max(1, args.bots || 2));
        const seed = Number.isInteger(args.seed) ? args.seed : 4242;
        const crew = ['Ann', 'Bo', 'Cy', 'Di'].slice(0, bots).map((name, i) => ({ name, class: ['Builder', 'Vanguard', 'Scout', 'Engineer'][i] }));
        const g = engine.createGame(seed, crew);
        const problems = [];
        let advanced = 0;
        for (let c = 0; c < cycles && g.phase === 'play'; c++) {
          const before = g.turn;
          g.players.forEach(p => { p.ready = true; });
          try {
            if (turn && turn.resolveTurn) { g.resolving = true; turn.resolveTurn(g, null, { enemies: true, world: true, narr: false }); g.resolving = false; }
            else g.turn += 1;
          } catch (e) { problems.push(`cycle ${before}: ${e.message}`); break; }
          if (g.turn === before + 1) advanced++;
          for (const p of g.players) {
            for (const [k, v] of Object.entries((p.civ && p.civ.resources) || {})) {
              if (!Number.isFinite(v) || v < 0) problems.push(`${p.name} resource ${k}=${v} at turn ${g.turn}`);
            }
          }
        }
        return sanitize({
          isolated: true, seed, bots, cyclesRequested: cycles, cyclesAdvanced: advanced,
          finalTurn: g.turn, phase: g.phase, victory: g.victory || null,
          fleetsAlive: g.fleets.filter(f => f.hp > 0).length, colonies: g.colonies.length,
          problems: problems.slice(0, 20),
        });
      },
    },
    {
      name: 'spawn_test_scenario', description: 'WRITE (gated): create/replace the isolated in-process test session from a seed. Never touches the live campaign.',
      inputSchema: {
        type: 'object',
        properties: { seed: { type: 'integer' }, bots: { type: 'integer', minimum: 1, maximum: 4 }, confirm: { type: 'boolean' }, adminToken: { type: 'string' } },
        required: ['confirm', 'adminToken'], additionalProperties: false,
      },
      handler: async (args = {}) => {
        requireWriteGate(args);
        const bots = Math.min(4, Math.max(1, args.bots || 2));
        const seed = Number.isInteger(args.seed) ? args.seed : 777;
        const crew = ['Ann', 'Bo', 'Cy', 'Di'].slice(0, bots).map((name, i) => ({ name, class: ['Builder', 'Vanguard', 'Scout', 'Engineer'][i] }));
        testSession = engine.createGame(seed, crew);
        return sanitize({ testSession: true, seed, turn: testSession.turn, players: testSession.players.map(p => p.name), fleets: testSession.fleets.length });
      },
    },
    {
      name: 'apply_balance_tweak', description: 'WRITE (gated): record a stat tweak in the test-session balance overlay only (balance_report reflects it, marked). Live game stats are never modified.',
      inputSchema: {
        type: 'object',
        properties: {
          unitId: { type: 'string' }, stat: { type: 'string' }, value: { type: 'number' },
          confirm: { type: 'boolean' }, adminToken: { type: 'string' },
        },
        required: ['unitId', 'stat', 'value', 'confirm', 'adminToken'], additionalProperties: false,
      },
      handler: async (args = {}) => {
        requireWriteGate(args);
        if (!engine.UNITS || !engine.UNITS[args.unitId]) throw new Error(`Unknown unitId: ${args.unitId}`);
        if (!['hp', 'sh', 'atk', 'mv', 'vis', 'rng', 'ev'].includes(args.stat)) throw new Error(`Stat not tweakable: ${args.stat}`);
        if (!Number.isFinite(args.value)) throw new Error('value must be a finite number');
        const key = `unit:${args.unitId}`;
        balanceOverlay[key] = { ...(balanceOverlay[key] || {}), [args.stat]: args.value };
        return sanitize({ overlay: balanceOverlay, note: 'Test-session overlay only; live stats unchanged. Ship real balance changes via PR.' });
      },
    },
    {
      name: 'restart_server', description: 'WRITE (gated): restart the STARFALL server process via STARFALL_RESTART_CMD configured on the MCP host. Refused unless writes enabled, admin token matches, confirm:true, and a restart command is configured. This DOES interrupt the live session — Karl approval only.',
      inputSchema: {
        type: 'object',
        properties: { confirm: { type: 'boolean' }, adminToken: { type: 'string' } },
        required: ['confirm', 'adminToken'], additionalProperties: false,
      },
      handler: async (args = {}) => {
        requireWriteGate(args);
        const cmd = env.STARFALL_RESTART_CMD;
        if (!cmd) throw new Error('Restart not configured: set STARFALL_RESTART_CMD on the MCP host (e.g. a docker compose restart line) to enable.');
        const { execFile } = require('child_process');
        const [bin, ...rest] = cmd.split(/\s+/).filter(Boolean);
        await new Promise((resolve, reject) => execFile(bin, rest, { timeout: 60000 }, (e, stdout, stderr) => e ? reject(new Error(`restart failed: ${stderr || e.message}`)) : resolve(stdout)));
        return { restarted: true, at: new Date().toISOString() };
      },
    },
  ];

  const byName = new Map(tools.map(t => [t.name, t]));

  async function handleRpc(msg) {
    if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
      return { jsonrpc: '2.0', id: (msg && msg.id) ?? null, error: { code: -32600, message: 'Invalid Request' } };
    }
    const { id, method, params } = msg;
    const reply = result => ({ jsonrpc: '2.0', id, result });
    const fail = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
    try {
      switch (method) {
        case 'initialize':
          return reply({
            protocolVersion: (params && params.protocolVersion) || PROTOCOL_VERSION,
            capabilities: { tools: {} },
            serverInfo: SERVER_INFO,
            instructions: 'STARFALL read-first tools. Writes are gated and test-session only; never restart without Karl approval.',
          });
        case 'notifications/initialized':
        case 'notifications/cancelled':
          return null; // notification: no response
        case 'ping':
          return reply({});
        case 'tools/list':
          return reply({ tools: tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
        case 'tools/call': {
          const tool = byName.get(params && params.name);
          if (!tool) return fail(-32602, `Unknown tool: ${params && params.name}`);
          try {
            const result = await tool.handler((params && params.arguments) || {});
            return reply({ content: [{ type: 'text', text: JSON.stringify(result, null, 2) }], structuredContent: result, isError: false });
          } catch (e) {
            return reply({ content: [{ type: 'text', text: `Error: ${e.message}` }], isError: true });
          }
        }
        default:
          return fail(-32601, `Method not found: ${method}`);
      }
    } catch (e) {
      return fail(-32603, e.message);
    }
  }

  function checkHttpAuth(req) {
    const token = env.STARFALL_MCP_TOKEN;
    if (!token) return false; // fail closed: no token configured, no HTTP access
    const header = (req.headers && (req.headers.authorization || req.headers.Authorization)) || '';
    const presented = header.startsWith('Bearer ') ? header.slice(7) : '';
    return timingSafeEqualStr(presented, token);
  }

  return { tools, handleRpc, checkHttpAuth, sanitize, SERVER_INFO, PROTOCOL_VERSION };
}

module.exports = { createMcp, sanitize, timingSafeEqualStr, PROTOCOL_VERSION, SERVER_INFO };
