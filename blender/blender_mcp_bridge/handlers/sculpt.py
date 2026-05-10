"""Sculpt + paint mode handlers."""

import bpy

from core.dispatcher import register
from core.errors import NotFoundError, BlenderRuntimeError


def _obj(name: str) -> bpy.types.Object:
    o = bpy.data.objects.get(name)
    if not o:
        raise NotFoundError(f"object not found: {name}")
    return o


@register("sculpt.switch_mode")
def switch_mode(params: dict) -> dict:
    obj = _obj(params.get("object"))
    mode = params.get("mode")
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode=mode)
    return {"object": obj.name, "mode": mode}


@register("sculpt.brush_stroke")
def brush_stroke(params: dict) -> dict:
    obj = _obj(params.get("object"))
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    if obj.mode != "SCULPT":
        bpy.ops.object.mode_set(mode="SCULPT")

    brush_name = params.get("brush", "SculptDraw")
    if brush_name in bpy.data.brushes:
        bpy.context.tool_settings.sculpt.brush = bpy.data.brushes[brush_name]

    bpy.context.tool_settings.unified_paint_settings.size = int(params.get("size", 50))
    bpy.context.tool_settings.unified_paint_settings.strength = float(params.get("strength", 0.5))

    points = params.get("points") or []
    stroke = []
    for p in points:
        loc = p.get("location", [0.0, 0.0, 0.0])
        stroke.append(
            {
                "name": "stroke",
                "is_start": False,
                "location": tuple(loc),
                "mouse": (0.0, 0.0),
                "mouse_event": (0.0, 0.0),
                "x_tilt": 0.0,
                "y_tilt": 0.0,
                "pen_flip": False,
                "pressure": float(p.get("pressure", 1.0)),
                "size": int(params.get("size", 50)),
                "time": float(p.get("time", 0.0)),
            }
        )
    if stroke:
        stroke[0]["is_start"] = True

    try:
        bpy.ops.sculpt.brush_stroke(stroke=stroke)
    except Exception as exc:
        raise BlenderRuntimeError(f"brush_stroke failed: {exc}") from exc
    return {"object": obj.name, "brush": brush_name, "points": len(stroke)}
