#!/usr/bin/env node
'use strict';
/* STARFALL MCP server entrypoint.
 *   node mcp/server.js            -> stdio transport (local agents)
 *   node mcp/server.js --http     -> streamable HTTP POST /mcp
 * HTTP requires STARFALL_MCP_TOKEN (Bearer) and binds STARFALL_MCP_HOST
 * (default 127.0.0.1) : STARFALL_MCP_PORT (default 8091).
 * STARFALL_URL points at the game server (default http://127.0.0.1:8090).
 */
const http = require('http');
const readline = require('readline');
const { createMcp } = require('./starfall-mcp');

const mcp = createMcp();

if (process.argv.includes('--http')) {
  const host = process.env.STARFALL_MCP_HOST || '127.0.0.1';
  const port = Number(process.env.STARFALL_MCP_PORT) || 8091;
  if (!process.env.STARFALL_MCP_TOKEN) {
    console.error('STARFALL_MCP_TOKEN is not set: HTTP transport will refuse every request (fail closed). Set a long random token.');
  }
  const server = http.createServer((req, res) => {
    const send = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(obj)); };
    if (req.method === 'GET' && req.url === '/healthz') return send(200, { ok: true, server: 'starfall-mcp' });
    if (req.method !== 'POST' || !req.url.startsWith('/mcp')) return send(404, { error: 'POST /mcp only' });
    if (!mcp.checkHttpAuth(req)) return send(401, { jsonrpc: '2.0', id: null, error: { code: -32001, message: 'Unauthorized: Bearer STARFALL_MCP_TOKEN required' } });
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 262144) req.destroy(); });
    req.on('end', async () => {
      let msg;
      try { msg = JSON.parse(body); } catch (_) { return send(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }); }
      const out = await mcp.handleRpc(msg);
      if (out === null) { res.writeHead(202); return res.end(); }
      send(200, out);
    });
  });
  server.listen(port, host, () => console.error(`starfall-mcp HTTP on http://${host}:${port}/mcp (Bearer token required)`));
} else {
  const rl = readline.createInterface({ input: process.stdin, terminal: false });
  rl.on('line', async line => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch (_) { return; }
    const out = await mcp.handleRpc(msg);
    if (out !== null) process.stdout.write(JSON.stringify(out) + '\n');
  });
}
