"""Object handlers."""

import bpy

from core.dispatcher import register
from core.errors import NotFoundError, ValidationError, BlenderRuntimeError
from core import serializer as ser


def _obj(name: str) -> bpy.types.Object:
    o = bpy.data.objects.get(name)
    if not o:
        raise NotFoundError(f"object not found: {name}")
    return o


@register("object.list")
def list_objects(params: dict) -> dict:
    scene_name = params.get("scene")
    type_filter = params.get("type_filter", "ALL")
    scene = bpy.data.scenes.get(scene_name) if scene_name else bpy.context.scene
    if not scene:
        raise NotFoundError(f"scene not found: {scene_name}")
    out = []
    for o in scene.objects:
        if type_filter != "ALL" and o.type != type_filter:
            continue
        out.append(ser.serialize_object(o))
    return {"scene": scene.name, "count": len(out), "objects": out}


@register("object.get_info")
def get_info(params: dict) -> dict:
    o = _obj(params.get("name"))
    return ser.serialize_object_full(
        o,
        geometry_stats=bool(params.get("include_geometry_stats", True)),
        modifiers=bool(params.get("include_modifiers", True)),
        materials=bool(params.get("include_materials", True)),
        animation=bool(params.get("include_animation", False)),
        constraints=bool(params.get("include_constraints", False)),
    )


@register("object.get_selection")
def get_selection(_params: dict) -> dict:
    sel = [ser.serialize_object(o) for o in bpy.context.selected_objects]
    active = bpy.context.view_layer.objects.active
    return {
        "selected": sel,
        "active": active.name if active else None,
    }


_PRIMITIVE_OPS = {
    "cube": ("mesh.primitive_cube_add", "size"),
    "uv_sphere": ("mesh.primitive_uv_sphere_add", "radius"),
    "ico_sphere": ("mesh.primitive_ico_sphere_add", "radius"),
    "plane": ("mesh.primitive_plane_add", "size"),
    "cylinder": ("mesh.primitive_cylinder_add", "radius"),
    "cone": ("mesh.primitive_cone_add", "radius1"),
    "torus": ("mesh.primitive_torus_add", "major_radius"),
    "monkey": ("mesh.primitive_monkey_add", "size"),
}


@register("object.create")
def create(params: dict) -> dict:
    type_ = params.get("type")
    name = params.get("name")
    location = tuple(params.get("location", (0.0, 0.0, 0.0)))
    rotation = tuple(params.get("rotation_euler", (0.0, 0.0, 0.0)))
    scale = tuple(params.get("scale", (1.0, 1.0, 1.0)))
    size = params.get("size")

    if type_ in _PRIMITIVE_OPS:
        op, size_field = _PRIMITIVE_OPS[type_]
        kwargs = {"location": location, "rotation": rotation}
        if size is not None:
            kwargs[size_field] = float(size)
        if type_ in ("uv_sphere", "ico_sphere") and "segments" in params:
            kwargs["segments"] = int(params["segments"])
        if type_ == "uv_sphere" and "rings" in params:
            kwargs["ring_count"] = int(params["rings"])
        # Resolve module path: bpy.ops.<group>.<name>
        group, fn = op.split(".", 1)
        getattr(getattr(bpy.ops, group), fn)(**kwargs)
    elif type_ == "empty":
        bpy.ops.object.empty_add(location=location, rotation=rotation)
    elif type_ == "text":
        bpy.ops.object.text_add(location=location, rotation=rotation)
        if "text_body" in params:
            bpy.context.object.data.body = str(params["text_body"])
    elif type_ == "curve_bezier":
        bpy.ops.curve.primitive_bezier_curve_add(location=location, rotation=rotation)
    elif type_ == "curve_nurbs":
        bpy.ops.curve.primitive_nurbs_curve_add(location=location, rotation=rotation)
    else:
        raise ValidationError(f"unknown object type: {type_}")

    obj = bpy.context.object
    obj.scale = scale
    if name:
        obj.name = name

    if params.get("collection"):
        coll = bpy.data.collections.get(params["collection"])
        if not coll:
            coll = bpy.data.collections.new(params["collection"])
            bpy.context.scene.collection.children.link(coll)
        # Move object into the requested collection (and unlink elsewhere)
        for c in list(obj.users_collection):
            c.objects.unlink(obj)
        coll.objects.link(obj)

    return ser.serialize_object(obj)


@register("object.modify")
def modify(params: dict) -> dict:
    o = _obj(params.get("name"))
    if "rename" in params and params["rename"]:
        o.name = params["rename"]
    transform = params.get("transform") or {}
    if "location" in transform:
        o.location = tuple(transform["location"])
    if "rotation_euler" in transform:
        o.rotation_euler = tuple(transform["rotation_euler"])
    if "scale" in transform:
        o.scale = tuple(transform["scale"])
    vis = params.get("visibility") or {}
    for k in ("hide_viewport", "hide_render", "hide_select"):
        if k in vis:
            setattr(o, k, bool(vis[k]))
    if "parent" in params:
        if params["parent"] is None:
            o.parent = None
        else:
            o.parent = _obj(params["parent"])
    add = params.get("add_constraint")
    if add:
        c = o.constraints.new(type=add["type"])
        if "name" in add and add["name"]:
            c.name = add["name"]
        if "target" in add and add["target"]:
            try:
                c.target = _obj(add["target"])
            except Exception as exc:
                raise BlenderRuntimeError(f"cannot set constraint target: {exc}")
        c.influence = float(add.get("influence", 1.0))
    rm = params.get("remove_constraint")
    if rm and rm in o.constraints:
        o.constraints.remove(o.constraints[rm])
    return ser.serialize_object(o)


@register("object.duplicate")
def duplicate(params: dict) -> dict:
    o = _obj(params.get("name"))
    linked = bool(params.get("linked", False))
    new_name = params.get("new_name")
    offset = tuple(params.get("offset", (0.0, 0.0, 0.0)))

    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.duplicate(linked=linked)
    new_obj = bpy.context.object
    if new_name:
        new_obj.name = new_name
    new_obj.location = (
        new_obj.location.x + offset[0],
        new_obj.location.y + offset[1],
        new_obj.location.z + offset[2],
    )
    return ser.serialize_object(new_obj)


@register("object.delete")
def delete(params: dict) -> dict:
    o = _obj(params.get("name"))
    delete_children = bool(params.get("delete_children", False))
    targets = [o]
    if delete_children:
        # Recursively gather descendants
        def walk(parent):
            for child in [c for c in bpy.data.objects if c.parent is parent]:
                targets.append(child)
                walk(child)

        walk(o)
    # Capture names before removal: bpy.data.objects.remove(t) invalidates the
    # StructRNA, after which `t.name` raises ReferenceError.
    names = [t.name for t in targets]
    for t in targets:
        bpy.data.objects.remove(t, do_unlink=True)
    return {"deleted": names}


@register("object.select")
def select(params: dict) -> dict:
    names = params.get("names") or []
    mode = params.get("mode", "set")
    active = params.get("active")
    if mode == "set":
        bpy.ops.object.select_all(action="DESELECT")
    for n in names:
        o = bpy.data.objects.get(n)
        if not o:
            continue
        o.select_set(mode != "remove")
    if active:
        a = bpy.data.objects.get(active)
        if a:
            bpy.context.view_layer.objects.active = a
    sel = [o.name for o in bpy.context.selected_objects]
    return {
        "selected": sel,
        "active": (
            bpy.context.view_layer.objects.active.name
            if bpy.context.view_layer.objects.active
            else None
        ),
    }


@register("object.parent")
def parent(params: dict) -> dict:
    child = _obj(params.get("child"))
    parent_name = params.get("parent")
    keep = bool(params.get("keep_transform", True))
    if parent_name is None:
        if keep:
            bpy.ops.object.select_all(action="DESELECT")
            child.select_set(True)
            bpy.context.view_layer.objects.active = child
            bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
        else:
            child.parent = None
        return {"child": child.name, "parent": None}
    parent_obj = _obj(parent_name)
    bpy.ops.object.select_all(action="DESELECT")
    child.select_set(True)
    parent_obj.select_set(True)
    bpy.context.view_layer.objects.active = parent_obj
    type_ = params.get("type", "OBJECT")
    op_type = {"OBJECT": "OBJECT", "BONE": "BONE", "VERTEX": "VERTEX"}.get(type_, "OBJECT")
    bpy.ops.object.parent_set(type=op_type, keep_transform=keep)
    return {"child": child.name, "parent": parent_obj.name}


@register("object.join")
def join(params: dict) -> dict:
    active = _obj(params.get("active"))
    others = [_obj(n) for n in params.get("others", [])]
    bpy.ops.object.select_all(action="DESELECT")
    for o in others:
        o.select_set(True)
    active.select_set(True)
    bpy.context.view_layer.objects.active = active
    bpy.ops.object.join()
    return ser.serialize_object(active)


@register("object.separate")
def separate(params: dict) -> dict:
    o = _obj(params.get("name"))
    by = params.get("by", "LOOSE")
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode="EDIT")
    try:
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.separate(type=by)
    finally:
        bpy.ops.object.mode_set(mode="OBJECT")
    return {"separated_from": o.name, "by": by}
