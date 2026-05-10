"""
Blender MCP Bridge addon.

Runs a WebSocket server inside Blender that exposes a JSON-RPC interface
backed by handler functions in `core.handlers.*`. The Node MCP server connects
as a client.

Architecture:
- A daemon thread hosts an asyncio event loop that runs `websockets.serve(...)`.
- WebSocket message handlers parse JSON-RPC frames and submit them to the
  main-thread executor (`core.executor`) via `concurrent.futures.Future`.
- A `bpy.app.timers.register(...)` callback drains the executor queue on
  Blender's main thread, dispatches via `core.dispatcher`, and resolves the
  Future with the result/error.
- Subscriptions are fanned out via `core.event_bus`, which is itself driven by
  `bpy.app.handlers.*` callbacks and `render` callbacks running on the main
  thread.

Install: Edit > Preferences > Add-ons > Install... > select this file > enable.
"""

bl_info = {
    "name": "Blender MCP Bridge",
    "author": "Blender MCP Server Contributors",
    "version": (1, 0, 0),
    "blender": (4, 0, 0),
    "location": "Background service",
    "description": "WebSocket JSON-RPC bridge for the Blender MCP server",
    "category": "System",
}

import os
import sys
import threading

# Make sibling packages importable when this file is loaded as an addon.
_THIS_DIR = os.path.dirname(os.path.abspath(__file__))
if _THIS_DIR not in sys.path:
    sys.path.insert(0, _THIS_DIR)

import bpy  # noqa: E402

from core import server as core_server  # noqa: E402
from core import executor as core_executor  # noqa: E402
from core import event_bus as core_event_bus  # noqa: E402
from core.dispatcher import dispatcher  # noqa: E402

# Importing each handler module triggers @register decorators that populate the dispatcher.
from handlers import scene as _scene  # noqa: F401, E402
from handlers import objects as _objects  # noqa: F401, E402
from handlers import collections as _collections  # noqa: F401, E402
from handlers import mesh as _mesh  # noqa: F401, E402
from handlers import materials as _materials  # noqa: F401, E402
from handlers import geometry_nodes as _gn  # noqa: F401, E402
from handlers import animation as _animation  # noqa: F401, E402
from handlers import camera as _camera  # noqa: F401, E402
from handlers import lighting as _lighting  # noqa: F401, E402
from handlers import rendering as _rendering  # noqa: F401, E402
from handlers import physics as _physics  # noqa: F401, E402
from handlers import sculpt as _sculpt  # noqa: F401, E402
from handlers import assets as _assets  # noqa: F401, E402
from handlers import io as _io  # noqa: F401, E402
from handlers import python_exec as _pyexec  # noqa: F401, E402
from handlers import events as _events  # noqa: F401, E402


_server_thread: threading.Thread | None = None
_timer_running = False


def _read_config() -> dict:
    """Read host/port from env (defaults match the Node side)."""
    return {
        "host": os.environ.get("BLENDER_BRIDGE_HOST", "127.0.0.1"),
        "port": int(os.environ.get("BLENDER_BRIDGE_PORT", "9876")),
        "path": os.environ.get("BLENDER_BRIDGE_PATH", "/mcp"),
        "operator_allowlist": [
            s.strip()
            for s in os.environ.get("BLENDER_OPERATOR_ALLOWLIST", "").split(",")
            if s.strip()
        ],
        "project_root": os.environ.get("BLENDER_PROJECT_ROOT", "") or None,
        "enable_run_python": os.environ.get(
            "BLENDER_ENABLE_RUN_PYTHON", "false"
        ).lower()
        in ("1", "true", "yes", "on"),
        "run_python_timeout_ms": int(
            os.environ.get("BLENDER_RUN_PYTHON_TIMEOUT_MS", "10000")
        ),
    }


def _drain_queue_timer():
    """bpy.app.timers callback: process queued commands on the main thread."""
    if not _timer_running:
        return None  # unregister
    try:
        core_executor.drain(dispatcher)
    except Exception as exc:  # pragma: no cover — timer must never raise
        print(f"[blender-mcp] executor drain error: {exc}", file=sys.stderr)
    return 0.01  # next tick: 10ms


def register():
    """Blender addon entry point."""
    global _server_thread, _timer_running

    if _server_thread is not None:
        return

    cfg = _read_config()

    # Hand the config to the modules that need it
    core_server.configure(cfg)
    core_event_bus.configure()

    _timer_running = True
    bpy.app.timers.register(_drain_queue_timer, persistent=True)

    _server_thread = threading.Thread(
        target=core_server.run_in_thread, args=(cfg,), daemon=True, name="mcp-ws-server"
    )
    _server_thread.start()
    print(
        f"[blender-mcp] starting WebSocket server on ws://{cfg['host']}:{cfg['port']}{cfg['path']}...",
        file=sys.stderr,
    )


def unregister():
    """Blender addon teardown."""
    global _server_thread, _timer_running
    _timer_running = False
    try:
        core_server.shutdown()
    except Exception:
        pass
    _server_thread = None
    print("[blender-mcp] bridge stopped", file=sys.stderr)


if __name__ == "__main__":
    register()
