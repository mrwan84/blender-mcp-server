"""
WebSocket JSON-RPC server.

Runs in a daemon thread with its own asyncio event loop. Accepts connections,
parses JSON-RPC frames, and submits handler invocations to the main-thread
executor. Responses are written back to the originating socket; subscription
events are fanned out via `event_bus`.

Internal sentinel methods (handled here, not by the dispatcher):
  system.ping       -> { ok: true, t: <epoch_ms> }
  system.subscribe  -> register a subscription
  system.unsubscribe-> tear it down
"""

from __future__ import annotations

import asyncio
import json
import sys
from typing import Any, Optional

def _import_websockets():
    """Import the `websockets` package.

    Blender's embedded Python sometimes excludes the user site-packages
    directory from sys.path even when standalone `python.exe` includes it.
    To avoid forcing the user to do an elevated `pip install` into Blender's
    bundled site-packages, we try the import once, and if it fails we
    explicitly add user-site to sys.path and try again. This is a
    no-op if websockets is already installed in Blender's site-packages.
    """
    import sys as _sys

    try:
        import websockets as _ws

        return _ws
    except ImportError:
        pass

    candidates = []
    try:
        import site as _site

        try:
            candidates.append(_site.getusersitepackages())
        except Exception:
            pass
        try:
            candidates.extend(_site.getsitepackages() or [])
        except Exception:
            pass
    except Exception:
        pass

    for candidate in candidates:
        if candidate and candidate not in _sys.path:
            _sys.path.insert(0, candidate)
    try:
        import websockets as _ws

        return _ws
    except Exception:
        return None


websockets = _import_websockets()
WebSocketServerProtocol = Any  # type: ignore  # only used for type hints

from . import executor as core_executor
from . import event_bus as core_event_bus
from .errors import BridgeError, ValidationError


_loop: Optional[asyncio.AbstractEventLoop] = None
_stop_event: Optional[asyncio.Event] = None
_server = None
_config: dict = {}


def configure(cfg: dict) -> None:
    global _config
    _config = cfg


def _send_loop() -> Optional[asyncio.AbstractEventLoop]:
    return _loop


async def _handle_message(ws, raw: str) -> None:
    """Parse a single inbound JSON-RPC frame and dispatch."""
    try:
        msg = json.loads(raw)
    except json.JSONDecodeError as exc:
        await _send_error(ws, None, -32700, f"parse error: {exc}")
        return

    if not isinstance(msg, dict) or msg.get("jsonrpc") != "2.0":
        await _send_error(ws, msg.get("id") if isinstance(msg, dict) else None, -32600, "invalid request")
        return

    method = msg.get("method")
    params = msg.get("params") or {}
    msg_id = msg.get("id")

    if not isinstance(method, str):
        await _send_error(ws, msg_id, -32600, "missing method")
        return

    # Internal sentinel methods
    if method == "system.ping":
        await _send_result(ws, msg_id, {"ok": True})
        return
    if method == "system.subscribe":
        topic = params.get("topic")
        sub_id = params.get("subscriptionId")
        if not topic or not sub_id:
            await _send_error(ws, msg_id, -32602, "subscribe requires topic + subscriptionId")
            return
        core_event_bus.subscribe(topic, sub_id, ws)
        await _send_result(ws, msg_id, {"subscribed": True, "subscriptionId": sub_id})
        return
    if method == "system.unsubscribe":
        sub_id = params.get("subscriptionId")
        if not sub_id:
            await _send_error(ws, msg_id, -32602, "unsubscribe requires subscriptionId")
            return
        core_event_bus.unsubscribe(sub_id)
        await _send_result(ws, msg_id, {"unsubscribed": True, "subscriptionId": sub_id})
        return

    # Regular handler dispatch (must run on Blender's main thread)
    fut = core_executor.submit(method, params)
    try:
        result = await asyncio.wrap_future(fut, loop=_loop)
        await _send_result(ws, msg_id, result)
    except BridgeError as exc:
        await _send_error(ws, msg_id, exc.code, exc.message, exc.data)
    except ValidationError as exc:  # pragma: no cover - covered by BridgeError above
        await _send_error(ws, msg_id, exc.code, exc.message, exc.data)
    except Exception as exc:  # pragma: no cover - safety net
        await _send_error(ws, msg_id, -32603, f"internal: {exc}")


async def _send_result(ws, msg_id, result) -> None:
    payload = {"jsonrpc": "2.0", "id": msg_id, "result": result}
    try:
        await ws.send(json.dumps(payload, default=_json_default))
    except Exception:
        pass


async def _send_error(ws, msg_id, code, message, data=None) -> None:
    err = {"code": code, "message": message}
    if data is not None:
        err["data"] = data
    payload = {"jsonrpc": "2.0", "id": msg_id, "error": err}
    try:
        await ws.send(json.dumps(payload, default=_json_default))
    except Exception:
        pass


def _json_default(o):
    """Last-resort JSON encoder for unfamiliar Blender wrappers."""
    try:
        return list(o)
    except Exception:
        return str(o)


async def _connection_handler(ws, *_args):
    # The websockets package changed handler signatures across versions:
    # legacy (<=v13) called handler(ws, path); v15+ asyncio calls handler(ws).
    # Accept both by ignoring any extra positional args.
    try:
        async for raw in ws:
            await _handle_message(ws, raw)
    except Exception as exc:
        # Connection drops (peer killed, OS reset, abrupt restart of the Node
        # MCP server) surface as websockets.exceptions.ConnectionClosed* or as
        # OSError/ConnectionResetError. None of these are bugs — they're
        # routine lifecycle events — so absorb them silently. Any other
        # unexpected error gets a single concise log line, no traceback.
        name = type(exc).__name__
        if name not in {
            "ConnectionClosed",
            "ConnectionClosedOK",
            "ConnectionClosedError",
            "ConnectionResetError",
            "BrokenPipeError",
            "OSError",
        }:
            print(f"[blender-mcp] connection error: {name}: {exc}", file=sys.stderr)
    finally:
        core_event_bus.drop_connection(ws)


async def _serve():
    global _server, _stop_event
    if websockets is None:
        # Print sys.path so the user can see which directories were searched.
        print(
            "[blender-mcp] websockets package not importable. Install it with:\n"
            "  pip install websockets\n"
            "into Blender's bundled Python. sys.path was:\n  "
            + "\n  ".join(sys.path),
            file=sys.stderr,
        )
        return
    _stop_event = asyncio.Event()
    host = _config["host"]
    port = _config["port"]
    path = _config["path"]
    # We accept any HTTP path. (Old websockets versions used a `process_request`
    # callback to reject mismatched paths; the v15+ asyncio API changed the
    # signature, and a single dedicated endpoint doesn't need it anyway.)
    _server = await websockets.serve(
        _connection_handler,
        host,
        port,
        ping_interval=20,
        ping_timeout=20,
        max_size=2**24,  # 16MB inbound max
    )
    print(
        f"[blender-mcp] bridge listening on ws://{host}:{port}{path}",
        file=sys.stderr,
    )
    await _stop_event.wait()
    _server.close()
    await _server.wait_closed()


def run_in_thread(cfg: dict) -> None:
    """Entry point for the daemon thread: own asyncio loop + run server."""
    global _loop, _config
    _config = cfg
    _loop = asyncio.new_event_loop()
    asyncio.set_event_loop(_loop)
    core_event_bus.bind_loop(_loop)
    try:
        _loop.run_until_complete(_serve())
    except Exception as exc:  # pragma: no cover
        print(f"[blender-mcp] server crashed: {exc}", file=sys.stderr)
    finally:
        try:
            _loop.close()
        except Exception:
            pass


def shutdown() -> None:
    """Ask the server loop to stop. Safe to call from any thread."""
    if _loop and _stop_event and not _stop_event.is_set():
        _loop.call_soon_threadsafe(_stop_event.set)
