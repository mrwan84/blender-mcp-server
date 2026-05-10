"""Event configuration handler.

Subscriptions themselves are managed by `core.server` (system.subscribe /
system.unsubscribe). This module exposes a tunable flag that the depsgraph
hook in `core.event_bus` consults — letting the client opt in/out of the
heaviest scene_updates content (object lists, material updates, world).
"""

from core.dispatcher import register
from core import event_bus


@register("events.configure_scene_watch")
def configure_scene_watch(params: dict) -> dict:
    watch = params.get("watch") or {}
    if "objects" in watch:
        event_bus.SCENE_WATCH["objects"] = bool(watch["objects"])
    if "materials" in watch:
        event_bus.SCENE_WATCH["materials"] = bool(watch["materials"])
    if "world" in watch:
        event_bus.SCENE_WATCH["world"] = bool(watch["world"])
    return dict(event_bus.SCENE_WATCH)
