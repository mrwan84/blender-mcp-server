"""Geometry Nodes handlers."""

import bpy

from core.dispatcher import register
from core.errors import NotFoundError, BlenderRuntimeError


def _obj(name: str) -> bpy.types.Object:
    o = bpy.data.objects.get(name)
    if not o:
        raise NotFoundError(f"object not found: {name}")
    return o


def _ensure_tree(name: str) -> bpy.types.NodeTree:
    return bpy.data.node_groups.get(name) or bpy.data.node_groups.new(name, "GeometryNodeTree")


@register("geometry_nodes.create")
def create(params: dict) -> dict:
    obj = _obj(params.get("object"))
    mod_name = params.get("modifier_name") or "GeometryNodes"
    tree_name = params.get("tree_name") or f"{obj.name}_GN"
    starter = params.get("starter", "GROUP_INPUT_OUTPUT")

    if mod_name in obj.modifiers:
        mod = obj.modifiers[mod_name]
    else:
        mod = obj.modifiers.new(name=mod_name, type="NODES")

    tree = _ensure_tree(tree_name)
    mod.node_group = tree

    nodes = tree.nodes
    links = tree.links
    if starter == "EMPTY":
        nodes.clear()
    else:
        # Ensure Group Input + Group Output + Geometry pass-through
        if "Group Input" not in nodes:
            inp = nodes.new("NodeGroupInput")
            inp.location = (-200, 0)
        else:
            inp = nodes["Group Input"]
        if "Group Output" not in nodes:
            out = nodes.new("NodeGroupOutput")
            out.location = (400, 0)
        else:
            out = nodes["Group Output"]

        # Define input/output sockets if missing (Blender 4.x: tree.interface)
        try:
            if not any(s.in_out == "INPUT" and s.socket_type == "NodeSocketGeometry" for s in tree.interface.items_tree):
                tree.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
            if not any(s.in_out == "OUTPUT" and s.socket_type == "NodeSocketGeometry" for s in tree.interface.items_tree):
                tree.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
        except AttributeError:
            # Older API fallback
            try:
                if not tree.inputs:
                    tree.inputs.new("NodeSocketGeometry", "Geometry")
                if not tree.outputs:
                    tree.outputs.new("NodeSocketGeometry", "Geometry")
            except Exception as exc:
                raise BlenderRuntimeError(f"failed to set up GN sockets: {exc}") from exc

        if starter == "POINT_DISTRIBUTE":
            try:
                dpof = nodes.new("GeometryNodeDistributePointsOnFaces")
                dpof.location = (0, 0)
                links.new(inp.outputs[0], dpof.inputs["Mesh"])
                links.new(dpof.outputs["Points"], out.inputs[0])
            except Exception as exc:
                raise BlenderRuntimeError(f"failed to add starter nodes: {exc}") from exc
        else:
            # GROUP_INPUT_OUTPUT — just pass-through
            try:
                links.new(inp.outputs[0], out.inputs[0])
            except Exception:
                pass

    return {"object": obj.name, "modifier": mod.name, "tree": tree.name}


@register("geometry_nodes.modify")
def modify(params: dict) -> dict:
    tree = bpy.data.node_groups.get(params.get("tree", ""))
    if not tree:
        raise NotFoundError(f"node tree not found: {params.get('tree')}")
    nodes = tree.nodes
    links = tree.links

    added = []
    for n in params.get("add_nodes") or []:
        node = nodes.new(n["type"])
        if "name" in n:
            node.name = n["name"]
        if "location" in n:
            node.location = tuple(n["location"])
        for k, v in (n.get("inputs") or {}).items():
            if k in node.inputs:
                try:
                    node.inputs[k].default_value = v
                except Exception:
                    pass
        added.append(node.name)

    for ln in params.get("add_links") or []:
        fn = nodes.get(ln["from_node"])
        tn = nodes.get(ln["to_node"])
        if not (fn and tn):
            continue
        try:
            fs = fn.outputs[ln["from_socket"]] if isinstance(ln["from_socket"], str) else fn.outputs[int(ln["from_socket"])]
            ts = tn.inputs[ln["to_socket"]] if isinstance(ln["to_socket"], str) else tn.inputs[int(ln["to_socket"])]
            links.new(fs, ts)
        except Exception:
            continue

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
        except Exception:
            pass

    return {"tree": tree.name, "added_nodes": added, "node_count": len(nodes)}


@register("geometry_nodes.evaluate")
def evaluate(params: dict) -> dict:
    obj = _obj(params.get("object"))
    bpy.context.view_layer.update()
    obj.update_tag()
    return {"object": obj.name, "evaluated": True}
