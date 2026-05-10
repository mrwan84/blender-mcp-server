"""Mesh edit + modifier handlers."""

import bpy

from core.dispatcher import register
from core.errors import NotFoundError, ValidationError, BlenderRuntimeError


def _obj(name: str) -> bpy.types.Object:
    o = bpy.data.objects.get(name)
    if not o:
        raise NotFoundError(f"object not found: {name}")
    if o.type != "MESH":
        raise ValidationError(f"object '{name}' is not a mesh")
    return o


def _select_into_edit(o: bpy.types.Object, mode: str, indices, all_: bool) -> None:
    """Enter edit mode and set up selection per the spec."""
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_mode(type=mode)
    bpy.ops.mesh.select_all(action="DESELECT")
    if all_:
        bpy.ops.mesh.select_all(action="SELECT")
        return
    if not indices:
        return
    bpy.ops.object.mode_set(mode="OBJECT")
    me = o.data
    if mode == "VERT":
        coll = me.vertices
    elif mode == "EDGE":
        coll = me.edges
    else:
        coll = me.polygons
    for i in indices:
        if 0 <= i < len(coll):
            coll[i].select = True
    bpy.ops.object.mode_set(mode="EDIT")


@register("mesh.edit")
def edit(params: dict) -> dict:
    o = _obj(params.get("name"))
    operation = params.get("operation")
    sel = params.get("selection") or {}
    p = params.get("params") or {}
    _select_into_edit(o, sel.get("mode", "FACE"), sel.get("indices") or [], bool(sel.get("all", False)))

    try:
        if operation == "extrude":
            bpy.ops.mesh.extrude_region_move(
                TRANSFORM_OT_translate={"value": (0.0, 0.0, float(p.get("offset", 1.0)))}
            )
        elif operation == "inset":
            bpy.ops.mesh.inset(thickness=float(p.get("thickness", 0.1)))
        elif operation == "bevel":
            bpy.ops.mesh.bevel(
                offset=float(p.get("width", 0.1)),
                segments=int(p.get("segments", 1)),
            )
        elif operation == "subdivide":
            bpy.ops.mesh.subdivide(number_cuts=int(p.get("cuts", 1)))
        elif operation == "merge":
            bpy.ops.mesh.merge(type=p.get("type", "CENTER"))
        elif operation == "dissolve":
            mode = sel.get("mode", "FACE")
            if mode == "VERT":
                bpy.ops.mesh.dissolve_verts()
            elif mode == "EDGE":
                bpy.ops.mesh.dissolve_edges()
            else:
                bpy.ops.mesh.dissolve_faces()
        elif operation == "triangulate":
            bpy.ops.mesh.quads_convert_to_tris()
        elif operation == "decimate":
            # Mesh-edit decimate works on the current selection
            bpy.ops.mesh.decimate(ratio=float(p.get("ratio", 0.5)))
        else:
            raise ValidationError(f"unknown operation: {operation}")
    except (ValidationError, NotFoundError):
        bpy.ops.object.mode_set(mode="OBJECT")
        raise
    except Exception as exc:
        bpy.ops.object.mode_set(mode="OBJECT")
        raise BlenderRuntimeError(f"mesh.{operation} failed: {exc}") from exc
    finally:
        bpy.ops.object.mode_set(mode="OBJECT")

    return {"object": o.name, "operation": operation, "selection": sel}


@register("mesh.add_modifier")
def add_modifier(params: dict) -> dict:
    o = _obj(params.get("object"))
    type_ = params.get("type")
    name = params.get("name") or type_.title()
    settings = params.get("settings") or {}
    mod = o.modifiers.new(name=name, type=type_)
    if mod is None:
        raise BlenderRuntimeError(f"failed to add modifier {type_}")
    for k, v in settings.items():
        if hasattr(mod, k):
            try:
                setattr(mod, k, v)
            except Exception as exc:
                raise BlenderRuntimeError(f"cannot set modifier.{k}: {exc}") from exc
    return {"object": o.name, "modifier": mod.name, "type": mod.type}


@register("mesh.apply_modifier")
def apply_modifier(params: dict) -> dict:
    o = _obj(params.get("object"))
    name = params.get("name") or ""
    if name not in o.modifiers:
        raise NotFoundError(f"modifier not found on '{o.name}': {name}")
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=name)
    return {"object": o.name, "applied": name}


@register("mesh.remove_modifier")
def remove_modifier(params: dict) -> dict:
    o = _obj(params.get("object"))
    name = params.get("name") or ""
    if name not in o.modifiers:
        raise NotFoundError(f"modifier not found on '{o.name}': {name}")
    o.modifiers.remove(o.modifiers[name])
    return {"object": o.name, "removed": name}
