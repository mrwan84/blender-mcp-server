# Blender MCP Server

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-brightgreen.svg)](https://nodejs.org/)
[![Blender](https://img.shields.io/badge/blender-4.x-orange.svg)](https://www.blender.org/)
[![MCP](https://img.shields.io/badge/MCP-1.x-purple.svg)](https://modelcontextprotocol.io/)

A production-grade [Model Context Protocol](https://modelcontextprotocol.io/) server that gives AI agents (Claude Desktop, MCP Inspector, custom clients) full programmatic control over Blender via a robust WebSocket RPC bridge.

**Repository:** <https://github.com/mrwan84/blender-mcp-server>

- **~80 tools** across 16 categories: scene, object, mesh, material, geometry nodes, animation, camera, lighting, rendering, physics, sculpt, assets, import/export, agent utilities, events.
- **8 resources** under `blender://` URIs for live scene state.
- **8 prompt templates** for common Blender workflows (cinematic lighting, procedural materials, low-poly environments, etc.).
- **Streaming subscriptions** for scene updates, render progress, and selection changes.
- **Pure JavaScript (ESM)**, Node 20+, no compile step. `zod` for validation, `pino` for logs, `ws` for transport, `vitest` for tests.
- **Sandboxed Python execution** behind an opt-in flag with AST allowlisting.
- **Docker**, **CI** (GitHub Actions), and **MIT** licensed.

---

## Architecture

```
   Claude Desktop / Inspector / Agent
                │   MCP / JSON-RPC over stdio
                ▼
   ┌──────────────────────────────────────────┐
   │  Node.js MCP Server (this repo, src/*)   │
   │  - McpServer + StdioServerTransport      │
   │  - Tools / Resources / Prompts           │
   │  - Zod validation, Pino logs,            │
   │    rate limiting, security middleware    │
   │  - BlenderClient (WebSocket RPC)         │
   └──────────────────────────────────────────┘
                │   WebSocket (ws://localhost:9876/mcp)
                ▼
   ┌──────────────────────────────────────────┐
   │  Blender Bridge addon (blender/*)        │
   │  - asyncio websockets server             │
   │    (background thread)                   │
   │  - bpy.app.timers main-thread dispatcher │
   │  - 16 handler modules                    │
   └──────────────────────────────────────────┘
                │
                ▼
            Blender (bpy)
```

**Why Blender-as-server?** Blender owns its event loop and persists across MCP server restarts. The Node side is the client, with auto-reconnect, heartbeat, and request correlation.

**Why a separate timer dispatcher?** `bpy` calls are not thread-safe and must run on Blender's main thread. The bridge runs an asyncio loop in a background thread; inbound RPC requests are placed on a `queue.Queue` and drained by a `bpy.app.timers.register(...)` callback on the main thread.

---

## Installation

### Prerequisites

- Node.js 20+
- Blender 4.0+ (only needed at runtime; the MCP server itself is just Node)
- The `websockets` Python package, importable from Blender's bundled Python.

#### Installing `websockets` into Blender's Python

```bash
# Find Blender's bundled Python
blender --version
# Then (Linux/macOS):
/path/to/blender/4.x/python/bin/python3 -m pip install websockets

# Windows: locate <Blender install>/4.x/python/bin/python.exe and run:
"C:\Program Files\Blender Foundation\Blender 4.x\4.x\python\bin\python.exe" -m pip install websockets
```

### Server install

```bash
git clone https://github.com/mrwan84/blender-mcp-server.git
cd blender-mcp-server
npm install
cp .env.example .env   # tweak for your setup
```

### Blender addon install

The bridge is a multi-file Python package, so it must be installed as a folder, **not** a single `.py` file. Two ways:

**Option A — Install the zip (recommended)**

1. Open Blender → **Edit → Preferences → Add-ons → Install...**
2. Select `blender/blender_mcp_bridge.zip` from this repo.
3. Enable "Blender MCP Bridge".

**Option B — Copy the folder manually**

1. Quit Blender.
2. Copy the entire `blender/blender_mcp_bridge/` folder into Blender's user addons directory:
   - Windows: `%APPDATA%\Blender Foundation\Blender\<version>\scripts\addons\`
   - macOS: `~/Library/Application Support/Blender/<version>/scripts/addons/`
   - Linux: `~/.config/blender/<version>/scripts/addons/`
3. Start Blender, **Edit → Preferences → Add-ons**, search "MCP Bridge", enable it.

Either way, you should see `[blender-mcp] bridge listening on ws://127.0.0.1:9876/mcp` on stderr after enabling.

**Optional environment variables** (set them before starting Blender so the addon picks them up):
- `BLENDER_BRIDGE_HOST` (default `127.0.0.1`)
- `BLENDER_BRIDGE_PORT` (default `9876`)
- `BLENDER_OPERATOR_ALLOWLIST` (comma-separated; empty = built-in default)
- `BLENDER_PROJECT_ROOT` (path containment)
- `BLENDER_ENABLE_RUN_PYTHON` (`true`/`false`; **default false**)

> **Troubleshooting:** if you previously installed `bridge.py` as a single file and got "No module named 'core'", uninstall it first (Add-ons → expand the entry → Uninstall), then install the zip from Option A.

---

## Quick start

### 1. Start the Blender bridge

Either install the addon (above), or run Blender headlessly with the bridge as a startup script:

```bash
blender --python blender/blender_mcp_bridge/__init__.py
```

### 2. Start the MCP server (development mode)

```bash
npm run dev
```

### 3. Wire it into a client

#### Claude Desktop

Drop the snippet from `examples/claude-desktop-config.json` into your Claude Desktop config (`%APPDATA%\Claude\claude_desktop_config.json` on Windows, `~/Library/Application Support/Claude/claude_desktop_config.json` on macOS). Restart Claude Desktop.

#### MCP Inspector

```bash
npm run inspector
```

This launches the official inspector UI; you can list tools, call them, read resources, and watch streaming events.

---

## Tool reference (summary)

| Category | Tools |
|---|---|
| Scene | `get_scene_info`, `new_scene`, `switch_scene`, `list_scenes`, `delete_scene`, `save_blend_file`, `open_blend_file`, `new_blend_file` |
| Object | `list_objects`, `get_object_info`, `create_object`, `modify_object`, `duplicate_object`, `delete_object`, `select_objects`, `parent_objects`, `join_objects`, `separate_object` |
| Collection | `list_collections`, `create_collection`, `delete_collection`, `move_object_to_collection` |
| Mesh | `edit_mesh`, `add_modifier`, `apply_modifier`, `remove_modifier` |
| Material | `list_materials`, `create_material`, `delete_material`, `apply_material`, `edit_material_nodes`, `list_textures`, `assign_texture` |
| Geometry Nodes | `create_geometry_nodes_setup`, `modify_geometry_nodes`, `evaluate_geometry_nodes` |
| Animation | `list_animations`, `set_keyframe`, `delete_keyframe`, `play_animation`, `pause_animation`, `stop_animation`, `set_timeline` |
| Camera | `create_camera`, `set_active_camera`, `move_camera`, `frame_selected`, `set_camera_properties` |
| Lighting | `create_light`, `modify_light`, `delete_light` |
| Rendering | `render_scene`, `render_animation`, `viewport_render`, `get_render_status`, `cancel_render` |
| Physics | `add_rigidbody`, `add_cloth_simulation`, `add_fluid_simulation`, `add_particle_system`, `bake_simulation` |
| Sculpt | `switch_mode`, `brush_stroke` |
| Assets | `list_assets`, `import_asset`, `search_assets` |
| Import/Export | `import_model`, `export_model` |
| Agent utilities | `run_python` (gated), `execute_blender_operator`, `undo`, `redo`, `get_console_logs`, `search_blender_docs` |
| Events / Subs | `subscribe_scene_updates`, `subscribe_render_progress`, `subscribe_selection_changes`, `unsubscribe` |

Each tool's input schema is defined with Zod in `src/schemas/<category>.js`. Sample request/response payloads live in `examples/`.

### Resources

- `blender://scene/current` — JSON snapshot of the active scene.
- `blender://scene/hierarchy` — collection/object tree.
- `blender://render/settings` — engine, samples, resolution, output.
- `blender://animation/timeline` — frame range, fps, current frame.
- `blender://stats/geometry` — per-object and total geometry stats.
- `blender://assets/library` — assets across libraries.
- `blender://selection/active` — current selection + active object.
- `blender://materials/{name}` — full shader graph for one material.

### Prompts

- `create_cinematic_lighting` (mood, subject, intensity)
- `generate_procedural_material` (target, material_kind, scale)
- `build_low_poly_environment` (theme, size, prop_count)
- `optimize_scene_for_rendering` (target_engine, priority)
- `setup_product_render_scene` (product, backdrop_color, camera_height)
- `create_animation_rig` (target_mesh, rig_type)
- `generate_geometry_nodes_system` (target_object, system, density)
- `create_stylized_environment` (style, subject_focus)

---

## Configuration

All configuration is read from environment variables (see `.env.example`). The server validates the resolved config at startup and refuses to boot on invalid input.

| Variable | Purpose | Default |
|---|---|---|
| `BLENDER_BRIDGE_HOST` | WebSocket host of the Blender addon | `127.0.0.1` |
| `BLENDER_BRIDGE_PORT` | WebSocket port | `9876` |
| `BLENDER_BRIDGE_PATH` | WebSocket URL path | `/mcp` |
| `BLENDER_RPC_TIMEOUT_MS` | Default per-call timeout | `30000` |
| `BLENDER_HEARTBEAT_INTERVAL_MS` | WS ping interval | `15000` |
| `BLENDER_HEARTBEAT_TIMEOUT_MS` | Time without pong before terminating | `30000` |
| `BLENDER_RECONNECT_BASE_MS` | Reconnect backoff base | `500` |
| `BLENDER_RECONNECT_MAX_MS` | Reconnect backoff ceiling | `15000` |
| `LOG_LEVEL` | `silent\|trace\|debug\|info\|warn\|error\|fatal` | `info` |
| `LOG_FORMAT` | `json` or `pretty` | `json` |
| `BLENDER_MCP_DEBUG` | If `1`, forces `level=debug` + `pretty` | `0` |
| `BLENDER_PROJECT_ROOT` | Absolute path; file ops contained under this | `(none)` |
| `BLENDER_OPERATOR_ALLOWLIST` | Comma-separated `bpy.ops` paths | `(built-in default)` |
| `BLENDER_ENABLE_RUN_PYTHON` | Enable the `run_python` tool | `false` |
| `BLENDER_RUN_PYTHON_TIMEOUT_MS` | Wall-clock timeout for `run_python` | `10000` |
| `BLENDER_RATE_LIMIT_CAPACITY` | Per-category token-bucket capacity | `60` |
| `BLENDER_RATE_LIMIT_REFILL_PER_SEC` | Tokens added per second | `20` |

---

## Development

```bash
npm install                # install deps
npm run dev                # start with --watch reload
npm run lint               # eslint
npm test                   # unit tests
npm run test:integration   # integration tests with mock bridge
npm run test:all           # all tests
npm run test:coverage      # with coverage
npm run inspector          # MCP Inspector for hands-on testing
```

### Project layout

```
src/
  server.js                    # MCP server bootstrap
  blender-client.js            # BlenderClient (transport + RPC + subs facade)
  config/                      # env -> validated Config
  bridge/                      # transport, RPC correlator, event manager, wire schemas
  schemas/                     # Zod schemas grouped by category
  tools/                       # MCP tool definitions, one file per category
  resources/                   # MCP resources (blender:// URIs)
  prompts/                     # MCP prompt templates
  middleware/                  # logging, validation, rate-limit, security, error mapping
  events/                      # internal event bus + subscription registry
  utils/                       # logger, errors, retry, async-queue, paths, ids

blender/
  blender_mcp_bridge.zip       # ready-to-install Blender addon
  blender_mcp_bridge/          # addon source (also the package layout)
    __init__.py                # addon entry; starts WS server + timer
    core/
      server.py                # asyncio websockets server
      dispatcher.py            # method -> handler registry
      executor.py              # main-thread queue dispatcher
      serializer.py            # bpy -> JSON-safe dicts
      event_bus.py             # subscriptions + bpy.app.handlers hooks
      security.py              # operator allowlist, path containment
      errors.py                # domain error types
    handlers/                  # one module per tool category

tests/
  unit/                        # schemas, errors, paths, retry, RPC schemas, ...
  integration/                 # mock bridge + end-to-end tool calls

docker/                        # Dockerfile, Dockerfile.dev, entrypoint.sh
.github/workflows/ci.yml       # CI: lint + unit + integration + docker build
examples/                      # claude-desktop config, sample request/response
```

### Adding a new tool

1. Define the input Zod schema in `src/schemas/<category>.js`.
2. Add the tool to `src/tools/<category>.js` using `defineTool({ … }, blender)`.
3. Implement the matching handler in `blender/handlers/<category>.py` decorated with `@register("<method>")`.
4. (Optional) Add a fixture-backed unit test for the schema and an integration test that drives the tool against `MockBridge`.

---

## Debugging

- Set `BLENDER_MCP_DEBUG=1` for `pretty` debug logs to **stderr** (stdout is reserved for MCP traffic).
- The MCP Inspector (`npm run inspector`) lets you see tool/resource/prompt traffic live.
- Blender's built-in System Console (`Window → Toggle System Console` on Windows) shows the addon's stderr.
- Common gotcha: `websockets` not installed in Blender's Python — the addon will print a clear error.
- The `agent.get_logs` tool returns the most recent stderr lines captured inside Blender, including the addon's own.

---

## Security

This server can drive Blender, which can read/write files and execute Python. Treat it accordingly.

| Surface | Default | Mitigation |
|---|---|---|
| Filesystem (save/open/import/export) | enabled | `BLENDER_PROJECT_ROOT` constrains every path; `..` traversal rejected |
| `execute_blender_operator` | enabled | Operator must match `BLENDER_OPERATOR_ALLOWLIST` (or built-in default of ~70 safe operators) |
| `run_python` | **disabled** | Set `BLENDER_ENABLE_RUN_PYTHON=true` to enable; AST allowlist blocks imports, dunders, `os/sys/subprocess/...`; wall-clock timeout |
| Rate limiting | enabled | Per-category token bucket prevents agent runaway loops |
| stdout pollution | n/a | Pino is wired to stderr to keep MCP stdio clean |

The `run_python` sandbox is **defense in depth, not a true escape-proof container**. Keep it disabled unless your threat model allows it.

---

## Deployment

### Docker

```bash
docker build -f docker/Dockerfile -t blender-mcp-server .
docker run --rm -i \
  -e BLENDER_BRIDGE_HOST=host.docker.internal \
  -e BLENDER_PROJECT_ROOT=/workspace \
  -v $PWD/workspace:/workspace \
  blender-mcp-server
```

`stdin_open: true` is required because MCP uses stdio.

### systemd

A minimal unit file:

```ini
[Unit]
Description=Blender MCP Server
After=network.target

[Service]
WorkingDirectory=/opt/blender-mcp-server
EnvironmentFile=/etc/blender-mcp-server/env
ExecStart=/usr/bin/node /opt/blender-mcp-server/src/server.js
Restart=on-failure
User=mcp
StandardInput=socket
StandardOutput=socket

[Install]
WantedBy=multi-user.target
```

(Pair with a `socket` unit so MCP clients can dial in.)

---

## Contributing

PRs and issues welcome at <https://github.com/mrwan84/blender-mcp-server>.

1. Fork the repo and create a feature branch from `main`.
2. Run `npm run lint && npm run test && npm run test:integration` before pushing.
3. Add tests for any new tool or behavior.
4. Keep changes scoped to one category per PR where practical.
5. Open a PR with a clear description of the change and any reproduction steps for bug fixes.

For bug reports, include your Node version, Blender version, OS, and the relevant log lines from `BLENDER_MCP_DEBUG=1`.

---

## License

MIT — see [LICENSE](./LICENSE).

Copyright © 2026 M.alsouki.
