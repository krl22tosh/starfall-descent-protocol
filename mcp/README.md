# STARFALL MCP Server

Read-first [Model Context Protocol](https://modelcontextprotocol.io) access to
STARFALL for agents (Muse, Hermes, LiteLLM MCP clients). Zero new
dependencies, free tier, Node built-ins only. The game server is untouched —
this is a separate process that reads its public/broadcast APIs and the
engine's stat tables.

## Tools

Read (always available):

| Tool | What it returns |
|---|---|
| `get_server_status` | health, version, write-gate status |
| `get_game_state` | sanitized campaign summary (turn/phase/counts/recent log) |
| `list_players` | captains (id/name/class/level) |
| `list_factions` | faction definitions + live fleets by owner |
| `list_fleets` | fleets, optional owner filter |
| `list_planets` | colonies |
| `balance_report` | unit/building stat tables (+ test overlay, marked) |
| `recent_events` | recent log + telemetry |
| `list_scenarios` | galaxy maps/forces/victories/events |
| `run_simulation` | isolated headless balance check (never the live campaign) |

Write (gated, see Security): `spawn_test_scenario`, `apply_balance_tweak`
(test-session overlay only), `restart_server` (only via a host-configured
restart command; interrupts the live session — Karl approval only).

All live output is sanitized: `token`/`secret`/`password`/`apiKey`-style keys
are stripped recursively.

## Security

Homelab rule: **no unauthenticated LAN MCP.**

- HTTP transport requires `Authorization: Bearer $STARFALL_MCP_TOKEN`.
  No token configured ⇒ every HTTP request refused (fail closed).
- Binds `127.0.0.1` by default. Set `STARFALL_MCP_HOST` to a LAN/Tailscale
  address explicitly. **Never port-forward this.**
- Write tools need all three: `STARFALL_MCP_ENABLE_WRITES=1`,
  `adminToken` matching `STARFALL_MCP_ADMIN_TOKEN`, and `confirm:true`.
  Writes only touch an isolated in-process test session / balance overlay,
  never Karl's live campaign. `restart_server` additionally needs
  `STARFALL_RESTART_CMD` configured on the MCP host.
- Tokens live in env files (chmod 600), never in chat or git.

## Run

```bash
# stdio (local agent spawns it)
STARFALL_URL=http://192.168.1.182:8090 node mcp/server.js

# streamable HTTP for Hermes / LiteLLM
STARFALL_URL=http://192.168.1.182:8090 \
STARFALL_MCP_TOKEN="$(openssl rand -hex 32)" \
STARFALL_MCP_HOST=192.168.1.182 STARFALL_MCP_PORT=8091 \
node mcp/server.js --http
```

Or `npm run mcp` / `npm run mcp:http`.

## Connect

**Hermes** (MCP client config, HTTP):

```yaml
mcp_servers:
  starfall:
    url: http://192.168.1.182:8091/mcp
    headers:
      Authorization: "Bearer ${STARFALL_MCP_TOKEN}"
```

**LiteLLM** (config.yaml MCP server entry): point it at the same
`http://192.168.1.182:8091/mcp` URL with the Bearer header; scope the
virtual key to read tools for agents.

**Muse / local agents** (stdio):

```json
{
  "mcpServers": {
    "starfall": {
      "command": "node",
      "args": ["mcp/server.js"],
      "env": { "STARFALL_URL": "http://192.168.1.182:8090" }
    }
  }
}
```

Hermes STARFALL scout skill: `skills/hermes-starfall-scout/SKILL.md`.
