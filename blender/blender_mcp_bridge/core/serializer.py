"""
Blender → JSON serializer.

Converts bpy data-blocks into JSON-safe dicts. The rule of thumb:
- Names instead of object references
- Lists instead of mathutils Vector/Color
- Primitive props only
- Avoid touching anything that could trigger an evaluation cycle
"""

from __future__ import annotations

from typing import Any, Iterable

import bpy


def vec(v: Any) -> list[float]:
    if v is None:
        return [0.0, 0.0, 0.0]
    return [float(c) for c in v]


def color(c: Any, with_alpha: bool = True) -> list[float]:
    if c is None:
        return [0.0, 0.0, 0.0, 1.0] if with_alpha else [0.0, 0.0, 0.0]
    arr = [float(x) for x in c]
    if with_alpha and len(arr) == 3:
        arr.append(1.0)
    return arr


def serialize_object(obj: bpy.types.Object) -> dict:
    """Light snapshot suitable for list_objects."""
    parent = obj.parent.name if obj.parent else None
    coll = obj.users_collection[0].name if obj.users_collection else None
    return {
        "name": obj.name,
        "type": obj.type,
        "location": vec(obj.location),
        "rotation_euler": vec(obj.rotation_euler),
        "scale": vec(obj.scale),
        "dimensions": vec(obj.dimensions),
        "hide_viewport": bool(obj.hide_viewport),
        "hide_render": bool(obj.hide_render),
        "hide_select": bool(obj.hide_select),
        "parent": parent,
        "collection": coll,
    }


def serialize_object_full(
    obj: bpy.types.Object,
    *,
    geometry_stats: bool = True,
    modifiers: bool = True,
    materials: bool = True,
    animation: bool = False,
    constraints: bool = False,
) -> dict:
    out = serialize_object(obj)
    if geometry_stats and obj.type == "MESH" and obj.data:
        m = obj.data
        out["geometry"] = {
            "vertices": len(m.vertices),
            "edges": len(m.edges),
            "polygons": len(m.polygons),
            "loops": len(m.loops),
        }
    if materials:
        out["materials"] = [
            {"slot": i, "material": s.material.name if s.material else None}
            for i, s in enumerate(obj.material_slots)
        ]
    if modifiers:
        out["modifiers"] = [
            {"name": m.name, "type": m.type, "show_viewport": bool(m.show_viewport)}
            for m in obj.modifiers
        ]
    if animation and obj.animation_data and obj.animation_data.action:
        a = obj.animation_data.action
        out["animation"] = {
            "action": a.name,
            "frame_range": [float(a.frame_range[0]), float(a.frame_range[1])],
            "fcurves": len(a.fcurves),
        }
    if constraints:
        out["constraints"] = [
            {"name": c.name, "type": c.type, "influence": float(c.influence)}
            for c in obj.constraints
        ]
    return out


def serialize_collection(c: bpy.types.Collection, *, deep: bool = True) -> dict:
    payload = {
        "name": c.name,
        "objects": [o.name for o in c.objects],
        "children": [serialize_collection(ch, deep=deep) if deep else ch.name for ch in c.children],
    }
    return payload


def serialize_material(m: bpy.types.Material) -> dict:
    return {
        "name": m.name,
        "use_nodes": bool(m.use_nodes),
        "diffuse_color": color(m.diffuse_color),
        "node_count": len(m.node_tree.nodes) if m.use_nodes and m.node_tree else 0,
        "users": int(m.users),
    }


def serialize_node(n: bpy.types.Node) -> dict:
    inputs = []
    for s in n.inputs:
        v = None
        try:
            v = s.default_value
            if hasattr(v, "__iter__"):
                v = list(v)
            else:
                v = float(v) if isinstance(v, (int, float)) else v
        except Exception:
            v = None
        inputs.append({"name": s.name, "type": s.type, "default": v, "is_linked": bool(s.is_linked)})
    return {
        "name": n.name,
        "type": n.bl_idname,
        "location": [float(n.location.x), float(n.location.y)],
        "inputs": inputs,
        "outputs": [{"name": s.name, "type": s.type, "is_linked": bool(s.is_linked)} for s in n.outputs],
    }


def serialize_light(o: bpy.types.Object) -> dict:
    L = o.data
    return {
        "name": o.name,
        "type": L.type if L else None,
        "color": color(L.color, with_alpha=False) if L else None,
        "energy": float(L.energy) if L else None,
        "shadow": bool(getattr(L, "use_shadow", True)),
        "location": vec(o.location),
    }


def serialize_camera(o: bpy.types.Object) -> dict:
    C = o.data
    return {
        "name": o.name,
        "type": C.type if C else None,
        "lens": float(C.lens) if C else None,
        "sensor_width": float(C.sensor_width) if C else None,
        "clip_start": float(C.clip_start) if C else None,
        "clip_end": float(C.clip_end) if C else None,
        "use_dof": bool(getattr(C.dof, "use_dof", False)) if C else None,
        "location": vec(o.location),
        "rotation_euler": vec(o.rotation_euler),
    }


def serialize_render_settings(scene: bpy.types.Scene) -> dict:
    r = scene.render
    return {
        "engine": r.engine,
        "resolution_x": int(r.resolution_x),
        "resolution_y": int(r.resolution_y),
        "resolution_percentage": int(r.resolution_percentage),
        "filepath": r.filepath,
        "fps": int(r.fps),
        "image_settings": {
            "file_format": r.image_settings.file_format,
            "color_mode": r.image_settings.color_mode,
        },
        "cycles": (
            {
                "samples": int(scene.cycles.samples) if hasattr(scene, "cycles") else None,
                "device": getattr(scene.cycles, "device", None) if hasattr(scene, "cycles") else None,
            }
            if r.engine == "CYCLES"
            else None
        ),
    }


def serialize_scene_summary(scene: bpy.types.Scene) -> dict:
    return {
        "name": scene.name,
        "frame_start": int(scene.frame_start),
        "frame_end": int(scene.frame_end),
        "frame_current": int(scene.frame_current),
        "fps": int(scene.render.fps),
        "active_camera": scene.camera.name if scene.camera else None,
        "object_count": len(scene.objects),
    }


def all_objects(it: Iterable[bpy.types.Object]) -> list[dict]:
    return [serialize_object(o) for o in it]
