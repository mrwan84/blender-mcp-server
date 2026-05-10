"""
Subscription bus.

Topics (publishers):
  - scene_updates       -> bpy.app.handlers.depsgraph_update_post
  - selection_changes   -> depsgraph_update_post + diff against last selection
  - render_progress     -> bpy.app.handlers.render_*

Subscribers register a (subscriptionId, websocket) pair via subscribe(); the
server loop sends `event.<topic>` frames over each subscriber's socket
whenever that topic publishes.

All publish fan-out is done via `asyncio.run_coroutine_threadsafe` because
publishers run on Blender's main thread while sends happen on the asyncio
loop in the server thread.
"""

from __future__ import annotations

import asyncio
import json
import sys
from typing import Any, Dict, Set, Tuple

import bpy

_loop: asyncio.AbstractEventLoop | None = None

# subscriptionId -> (topic, websocket)
_subs: Dict[str, Tuple[str, Any]] = {}

# Cached selection state for selection_changes diffing
_last_selection: Set[str] = set()


def configure() -> None:
    """Hook into bpy.app.handlers — idempotent (removes prior copies first)."""
    _unhook()
    bpy.app.handlers.depsgraph_update_post.append(_on_depsgraph_update)
    bpy.app.handlers.render_init.append(_on_render_init)
    bpy.app.handlers.render_pre.append(_on_render_pre)
    bpy.app.handlers.render_post.append(_on_render_post)
    bpy.app.handlers.render_cancel.append(_on_render_cancel)
    bpy.app.handlers.render_complete.append(_on_render_complete)
    bpy.app.handlers.render_stats.append(_on_render_stats)


def _unhook() -> None:
    for fn_name, slot in (
        ("_on_depsgraph_update", bpy.app.handlers.depsgraph_update_post),
        ("_on_render_init", bpy.app.handlers.render_init),
        ("_on_render_pre", bpy.app.handlers.render_pre),
        ("_on_render_post", bpy.app.handlers.render_post),
        ("_on_render_cancel", bpy.app.handlers.render_cancel),
        ("_on_render_complete", bpy.app.handlers.render_complete),
        ("_on_render_stats", bpy.app.handlers.render_stats),
    ):
        target = globals().get(fn_name)
        if target is None:
            continue
        try:
            while target in slot:
                slot.remove(target)
        except Exception:
            pass


def bind_loop(loop: asyncio.AbstractEventLoop) -> None:
    global _loop
    _loop = loop


def subscribe(topic: str, subscription_id: str, websocket) -> None:
    _subs[subscription_id] = (topic, websocket)


def unsubscribe(subscription_id: str) -> None:
    _subs.pop(subscription_id, None)


def drop_connection(ws) -> None:
    """Drop every subscription tied to a now-closed websocket."""
    dead = [sid for sid, (_, w) in _subs.items() if w is ws]
    for sid in dead:
        _subs.pop(sid, None)


def publish(topic: str, payload: Any) -> None:
    """Schedule fan-out on the asyncio loop."""
    if not _subs or not _loop:
        return
    matching = [(sid, ws) for sid, (t, ws) in _subs.items() if t == topic]
    if not matching:
        return
    asyncio.run_coroutine_threadsafe(_fanout(topic, matching, payload), _loop)


async def _fanout(topic: str, targets, payload: Any) -> None:
    text = json.dumps(
        {
            "jsonrpc": "2.0",
            "method": f"event.{topic}",
            "params": {
                "subscriptionId": None,  # filled in per-target below
                "payload": payload,
            },
        },
        default=lambda o: list(o) if hasattr(o, "__iter__") else str(o),
    )
    # We need per-target subscriptionId; rebuild per-target.
    for sid, ws in targets:
        per_target = json.dumps(
            {
                "jsonrpc": "2.0",
                "method": f"event.{topic}",
                "params": {"subscriptionId": sid, "payload": payload},
            },
            default=lambda o: list(o) if hasattr(o, "__iter__") else str(o),
        )
        try:
            await ws.send(per_target)
        except Exception as exc:  # pragma: no cover
            print(f"[blender-mcp] event send failed: {exc}", file=sys.stderr)


# === bpy handler hooks (run on the main thread) ============================

# Module-level config that scene-watch handler honors. Set by
# handlers/events.py:configure_scene_watch.
SCENE_WATCH = {"objects": True, "materials": True, "world": False}


def _on_depsgraph_update(scene, depsgraph=None):  # noqa: D401
    """Emit scene_updates and selection_changes events."""
    try:
        # Selection diff
        try:
            current = {o.name for o in bpy.context.selected_objects}
            global _last_selection
            if current != _last_selection:
                added = sorted(current - _last_selection)
                removed = sorted(_last_selection - current)
                _last_selection = current
                publish(
                    "selection_changes",
                    {
                        "selected": sorted(current),
                        "added": added,
                        "removed": removed,
                        "active": getattr(bpy.context.view_layer.objects.active, "name", None),
                    },
                )
        except Exception:
            pass

        # Scene update — keep payload small to avoid spamming.
        if SCENE_WATCH.get("objects"):
            updated = []
            try:
                for upd in depsgraph.updates if depsgraph else []:
                    name = getattr(upd.id, "name", None)
                    type_ = type(upd.id).__name__
                    if name:
                        updated.append({"name": name, "type": type_})
            except Exception:
                pass
            if updated:
                publish(
                    "scene_updates",
                    {"scene": scene.name, "updates": updated[:64]},
                )
    except Exception as exc:  # pragma: no cover
        print(f"[blender-mcp] depsgraph hook error: {exc}", file=sys.stderr)


def _on_render_init(scene):
    publish("render_progress", {"phase": "init", "scene": scene.name})


def _on_render_pre(scene):
    publish("render_progress", {"phase": "pre", "frame": scene.frame_current})


def _on_render_post(scene):
    publish("render_progress", {"phase": "post", "frame": scene.frame_current})


def _on_render_cancel(scene):
    publish("render_progress", {"phase": "cancel"})


def _on_render_complete(scene):
    publish("render_progress", {"phase": "complete"})


def _on_render_stats(stats=None):
    publish("render_progress", {"phase": "stats", "stats": str(stats) if stats else None})
