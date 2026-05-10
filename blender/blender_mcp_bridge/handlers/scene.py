"""Scene handlers."""

import bpy

from core.dispatcher import register
from core.errors import NotFoundError, ValidationError
from core.security import safe_path
from core import serializer as ser


def _resolve_scene(name: str | None) -> bpy.types.Scene:
    if name:
        s = bpy.data.scenes.get(name)
        if not s:
            raise NotFoundError(f"scene not found: {name}")
        return s
    return bpy.context.scene


@register("scene.get_info")
def get_info(params: dict) -> dict:
    scene = _resolve_scene(params.get("name"))
    return {
        "scene": ser.serialize_scene_summary(scene),
        "collections": [
            ser.serialize_collection(c, deep=False) for c in scene.collection.children
        ],
        "objects": ser.all_objects(scene.objects),
        "cameras": [ser.serialize_camera(o) for o in scene.objects if o.type == "CAMERA"],
        "lights": [ser.serialize_light(o) for o in scene.objects if o.type == "LIGHT"],
        "materials": [ser.serialize_material(m) for m in bpy.data.materials],
        "world": (scene.world.name if scene.world else None),
        "render": ser.serialize_render_settings(scene),
    }


@register("scene.get_hierarchy")
def get_hierarchy(params: dict) -> dict:
    scene = _resolve_scene(params.get("name"))
    return {
        "scene": scene.name,
        "root": ser.serialize_collection(scene.collection, deep=True),
    }


@register("scene.get_geometry_stats")
def get_geometry_stats(params: dict) -> dict:
    scene = _resolve_scene(params.get("name"))
    per_object = []
    totals = {"vertices": 0, "edges": 0, "polygons": 0, "loops": 0}
    for o in scene.objects:
        if o.type == "MESH" and o.data:
            stats = {
                "vertices": len(o.data.vertices),
                "edges": len(o.data.edges),
                "polygons": len(o.data.polygons),
                "loops": len(o.data.loops),
            }
            for k, v in stats.items():
                totals[k] += v
            per_object.append({"name": o.name, **stats})
    return {"scene": scene.name, "totals": totals, "objects": per_object}


@register("scene.new")
def new_scene(params: dict) -> dict:
    name = params.get("name") or ""
    scene_type = params.get("type", "NEW")
    if not name:
        raise ValidationError("name is required")
    bpy.ops.scene.new(type=scene_type)
    new = bpy.context.scene
    new.name = name
    return ser.serialize_scene_summary(new)


@register("scene.switch")
def switch(params: dict) -> dict:
    s = _resolve_scene(params.get("name"))
    bpy.context.window.scene = s
    return ser.serialize_scene_summary(s)


@register("scene.list")
def list_scenes(_params: dict) -> dict:
    return {
        "scenes": [ser.serialize_scene_summary(s) for s in bpy.data.scenes],
        "active": bpy.context.scene.name,
    }


@register("scene.delete")
def delete(params: dict) -> dict:
    name = params.get("name") or ""
    s = _resolve_scene(name)
    if len(bpy.data.scenes) <= 1:
        raise ValidationError("refusing to delete the only remaining scene")
    bpy.data.scenes.remove(s)
    return {"deleted": name}


@register("scene.save")
def save(params: dict) -> dict:
    import os

    fp = safe_path(params.get("filepath", ""))
    overwrite = bool(params.get("overwrite", False))
    if os.path.isdir(fp):
        raise ValidationError(f"path is a directory, not a .blend file: {fp}")
    if not fp.lower().endswith(".blend"):
        raise ValidationError(f"filepath must end in .blend: {fp}")
    parent = os.path.dirname(fp)
    if parent and not os.path.isdir(parent):
        raise ValidationError(f"parent directory does not exist: {parent}")
    if not overwrite and os.path.isfile(fp):
        raise ValidationError(f"file exists: {fp} (set overwrite=true to replace)")
    bpy.ops.wm.save_as_mainfile(filepath=fp, compress=bool(params.get("compress", False)))
    return {"filepath": fp}


@register("scene.open")
def open_file(params: dict) -> dict:
    fp = safe_path(params.get("filepath", ""))
    bpy.ops.wm.open_mainfile(filepath=fp, load_ui=bool(params.get("load_ui", True)))
    return {"filepath": fp, "scene": bpy.context.scene.name}


@register("scene.new_file")
def new_file(params: dict) -> dict:
    if params.get("use_factory_settings"):
        bpy.ops.wm.read_factory_settings()
    else:
        bpy.ops.wm.read_homefile()
    return {"scene": bpy.context.scene.name}
