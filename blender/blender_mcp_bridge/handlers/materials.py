"""Material + texture handlers."""

import bpy

from core.dispatcher import register
from core.errors import NotFoundError, ValidationError, BlenderRuntimeError
from core.security import safe_path
from core import serializer as ser


def _mat(name: str) -> bpy.types.Material:
    m = bpy.data.materials.get(name)
    if not m:
        raise NotFoundError(f"material not found: {name}")
    return m


@register("material.list")
def list_materials(params: dict) -> dict:
    used_only = bool(params.get("used_only", False))
    out = []
    for m in bpy.data.materials:
        if used_only and m.users == 0:
            continue
        out.append(ser.serialize_material(m))
    return {"count": len(out), "materials": out}


@register("material.create")
def create(params: dict) -> dict:
    name = params.get("name") or ""
    if not name:
        raise ValidationError("name is required")
    m = bpy.data.materials.new(name)
    if bool(params.get("use_nodes", True)):
        m.use_nodes = True
        nodes = m.node_tree.nodes
        bsdf = nodes.get("Principled BSDF")
        if bsdf:
            color = params.get("base_color", [0.8, 0.8, 0.8, 1.0])
            bsdf.inputs["Base Color"].default_value = tuple(color)
            bsdf.inputs["Metallic"].default_value = float(params.get("metallic", 0))
            bsdf.inputs["Roughness"].default_value = float(params.get("roughness", 0.5))
            if "ior" in params:
                try:
                    bsdf.inputs["IOR"].default_value = float(params["ior"])
                except KeyError:
                    pass
            if "emission_color" in params:
                ec = params["emission_color"]
                try:
                    bsdf.inputs["Emission Color"].default_value = (*ec, 1.0)
                except KeyError:
                    pass
            if "emission_strength" in params:
                try:
                    bsdf.inputs["Emission Strength"].default_value = float(
                        params["emission_strength"]
                    )
                except KeyError:
                    pass
    return ser.serialize_material(m)


@register("material.delete")
def delete(params: dict) -> dict:
    name = params.get("name") or ""
    m = _mat(name)
    if bool(params.get("unlink_from_objects", True)):
        for o in bpy.data.objects:
            for s in list(o.material_slots):
                if s.material == m:
                    s.material = None
    bpy.data.materials.remove(m)
    return {"deleted": name}


@register("material.apply")
def apply(params: dict) -> dict:
    obj_name = params.get("object") or ""
    mat_name = params.get("material") or ""
    obj = bpy.data.objects.get(obj_name)
    if not obj:
        raise NotFoundError(f"object not found: {obj_name}")
    mat = _mat(mat_name)

    slot = params.get("slot")
    if slot is None:
        if not obj.material_slots:
            obj.data.materials.append(mat)
        else:
            obj.data.materials.append(mat)
        slot_idx = len(obj.material_slots) - 1
    else:
        slot_idx = int(slot)
        while len(obj.material_slots) <= slot_idx:
            obj.data.materials.append(None)
        obj.material_slots[slot_idx].material = mat
    if bool(params.get("make_active", True)):
        obj.active_material_index = slot_idx
    return {"object": obj.name, "material": mat.name, "slot": slot_idx}


@register("material.list_textures")
def list_textures(_params: dict) -> dict:
    return {
        "images": [
            {
                "name": img.name,
                "filepath": img.filepath,
                "size": [int(img.size[0]), int(img.size[1])],
                "depth": int(img.depth),
                "users": int(img.users),
            }
            for img in bpy.data.images
        ]
    }


@register("material.assign_texture")
def assign_texture(params: dict) -> dict:
    mat = _mat(params.get("material") or "")
    image_path = safe_path(params.get("image_path", ""))
    socket = params.get("socket", "Base Color")
    colorspace = params.get("colorspace")

    img = bpy.data.images.load(image_path, check_existing=True)
    if colorspace:
        try:
            img.colorspace_settings.name = colorspace
        except Exception:
            pass

    mat.use_nodes = True
    tree = mat.node_tree
    bsdf = tree.nodes.get("Principled BSDF")
    if not bsdf:
        bsdf = tree.nodes.new("ShaderNodeBsdfPrincipled")

    tex = tree.nodes.new("ShaderNodeTexImage")
    tex.image = img
    if socket in bsdf.inputs:
        tree.links.new(tex.outputs["Color"], bsdf.inputs[socket])
    else:
        raise ValidationError(f"socket '{socket}' not found on Principled BSDF")

    return {
        "material": mat.name,
        "image": img.name,
        "socket": socket,
    }


@register("material.edit_nodes")
def edit_nodes(params: dict) -> dict:
    mat = _mat(params.get("material") or "")
    if not mat.use_nodes:
        mat.use_nodes = True
    tree = mat.node_tree
    nodes = tree.nodes
    links = tree.links

    added_nodes = []
    for n in params.get("add_nodes") or []:
        bl_idname = n.get("type")
        node = nodes.new(bl_idname)
        if "name" in n:
            node.name = n["name"]
        if "location" in n:
            loc = n["location"]
            node.location = (float(loc[0]), float(loc[1]))
        for k, v in (n.get("inputs") or {}).items():
            if k in node.inputs:
                try:
                    node.inputs[k].default_value = v
                except Exception:
                    pass
        for k, v in (n.get("properties") or {}).items():
            if hasattr(node, k):
                try:
                    setattr(node, k, v)
                except Exception:
                    pass
        added_nodes.append(node.name)

    for ln in params.get("add_links") or []:
        fn = nodes.get(ln["from_node"])
        tn = nodes.get(ln["to_node"])
        if not (fn and tn):
            continue
        fs = fn.outputs[ln["from_socket"]] if isinstance(ln["from_socket"], str) else fn.outputs[int(ln["from_socket"])]
        ts = tn.inputs[ln["to_socket"]] if isinstance(ln["to_socket"], str) else tn.inputs[int(ln["to_socket"])]
        links.new(fs, ts)

    for name in params.get("remove_nodes") or []:
        if name in nodes:
            nodes.remove(nodes[name])

    for s in params.get("set_inputs") or []:
        node = nodes.get(s["node"])
        if not node:
            continue
        try:
            inp = node.inputs[s["input"]] if isinstance(s["input"], str) else node.inputs[int(s["input"])]
            inp.default_value = s["value"]
        except Exception as exc:
            raise BlenderRuntimeError(f"set_input failed: {exc}") from exc

    return {
        "material": mat.name,
        "added_nodes": added_nodes,
        "node_count": len(nodes),
    }


@register("material.get_graph")
def get_graph(params: dict) -> dict:
    mat = _mat(params.get("name") or "")
    if not mat.use_nodes or not mat.node_tree:
        return {"name": mat.name, "use_nodes": False, "nodes": [], "links": []}
    return {
        "name": mat.name,
        "use_nodes": True,
        "nodes": [ser.serialize_node(n) for n in mat.node_tree.nodes],
        "links": [
            {
                "from_node": l.from_node.name,
                "from_socket": l.from_socket.name,
                "to_node": l.to_node.name,
                "to_socket": l.to_socket.name,
            }
            for l in mat.node_tree.links
        ],
    }
