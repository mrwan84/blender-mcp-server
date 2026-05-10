"""Collection handlers."""

import bpy

from core.dispatcher import register
from core.errors import NotFoundError, ValidationError
from core import serializer as ser


@register("collection.list")
def list_collections(params: dict) -> dict:
    scene_name = params.get("scene")
    scene = bpy.data.scenes.get(scene_name) if scene_name else bpy.context.scene
    if not scene:
        raise NotFoundError(f"scene not found: {scene_name}")
    return {
        "scene": scene.name,
        "root": ser.serialize_collection(scene.collection, deep=True),
    }


@register("collection.create")
def create(params: dict) -> dict:
    name = params.get("name") or ""
    if not name:
        raise ValidationError("name is required")
    coll = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    parent_name = params.get("parent")
    parent = (
        bpy.data.collections.get(parent_name)
        if parent_name
        else bpy.context.scene.collection
    )
    if parent and coll.name not in [c.name for c in parent.children]:
        parent.children.link(coll)
    return {"name": coll.name, "parent": parent.name if parent else None}


@register("collection.delete")
def delete(params: dict) -> dict:
    name = params.get("name") or ""
    coll = bpy.data.collections.get(name)
    if not coll:
        raise NotFoundError(f"collection not found: {name}")
    hierarchy = bool(params.get("hierarchy", False))
    if hierarchy:
        # Remove descendant collections + their objects
        def walk(c):
            for sub in list(c.children):
                walk(sub)
            for o in list(c.objects):
                bpy.data.objects.remove(o, do_unlink=True)
            bpy.data.collections.remove(c)

        walk(coll)
    else:
        bpy.data.collections.remove(coll)
    return {"deleted": name}


@register("collection.move_object")
def move_object(params: dict) -> dict:
    obj_name = params.get("object") or ""
    coll_name = params.get("collection") or ""
    obj = bpy.data.objects.get(obj_name)
    coll = bpy.data.collections.get(coll_name)
    if not obj:
        raise NotFoundError(f"object not found: {obj_name}")
    if not coll:
        raise NotFoundError(f"collection not found: {coll_name}")
    if bool(params.get("unlink_from_others", True)):
        for c in list(obj.users_collection):
            try:
                c.objects.unlink(obj)
            except Exception:
                pass
    if obj.name not in coll.objects:
        coll.objects.link(obj)
    return {"object": obj.name, "collection": coll.name}
