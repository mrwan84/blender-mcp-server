"""Light handlers."""

import bpy

from core.dispatcher import register
from core.errors import NotFoundError, ValidationError
from core import serializer as ser


def _light(name: str) -> bpy.types.Object:
    o = bpy.data.objects.get(name)
    if not o:
        raise NotFoundError(f"object not found: {name}")
    if o.type != "LIGHT":
        raise ValidationError(f"object '{name}' is not a light")
    return o


@register("lighting.create")
def create(params: dict) -> dict:
    type_ = params.get("type")
    if type_ not in {"POINT", "SUN", "SPOT", "AREA"}:
        raise ValidationError(f"invalid light type: {type_}")
    location = tuple(params.get("location", (0.0, 0.0, 3.0)))
    bpy.ops.object.light_add(type=type_, location=location)
    obj = bpy.context.object
    if "name" in params and params["name"]:
        obj.name = params["name"]
    L = obj.data
    if "color" in params:
        L.color = tuple(params["color"])
    if "energy" in params:
        L.energy = float(params["energy"])
    if "shadow" in params:
        try:
            L.use_shadow = bool(params["shadow"])
        except Exception:
            pass
    if "radius" in params and hasattr(L, "shadow_soft_size"):
        L.shadow_soft_size = float(params["radius"])
    if type_ == "SPOT":
        if "spot_size" in params:
            L.spot_size = float(params["spot_size"])
        if "spot_blend" in params:
            L.spot_blend = float(params["spot_blend"])
    if type_ == "AREA":
        if "area_size" in params:
            L.size = float(params["area_size"])
        if "area_size_y" in params:
            L.size_y = float(params["area_size_y"])
            L.shape = "RECTANGLE"
    if params.get("collection"):
        coll = bpy.data.collections.get(params["collection"])
        if coll and obj.name not in coll.objects:
            for c in list(obj.users_collection):
                c.objects.unlink(obj)
            coll.objects.link(obj)
    return ser.serialize_light(obj)


@register("lighting.modify")
def modify(params: dict) -> dict:
    obj = _light(params.get("name") or "")
    L = obj.data
    if "energy" in params:
        L.energy = float(params["energy"])
    if "color" in params:
        L.color = tuple(params["color"])
    if "shadow" in params:
        try:
            L.use_shadow = bool(params["shadow"])
        except Exception:
            pass
    if "radius" in params and hasattr(L, "shadow_soft_size"):
        L.shadow_soft_size = float(params["radius"])
    if L.type == "SPOT":
        if "spot_size" in params:
            L.spot_size = float(params["spot_size"])
        if "spot_blend" in params:
            L.spot_blend = float(params["spot_blend"])
    if L.type == "AREA":
        if "area_size" in params:
            L.size = float(params["area_size"])
        if "area_size_y" in params:
            L.size_y = float(params["area_size_y"])
    return ser.serialize_light(obj)


@register("lighting.delete")
def delete(params: dict) -> dict:
    obj = _light(params.get("name") or "")
    bpy.data.objects.remove(obj, do_unlink=True)
    return {"deleted": params["name"]}
