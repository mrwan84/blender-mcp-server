"""Import/export handlers."""

import bpy

from core.dispatcher import register
from core.errors import ValidationError, BlenderRuntimeError
from core.security import safe_path


_IMPORTERS = {
    "FBX": ("import_scene.fbx", {"filepath": "filepath", "global_scale": "scale"}),
    "OBJ": ("import_scene.obj", {"filepath": "filepath", "global_scale": "scale"}),
    "GLTF": ("import_scene.gltf", {"filepath": "filepath"}),
    "USD": ("wm.usd_import", {"filepath": "filepath", "scale": "scale"}),
    "ALEMBIC": ("wm.alembic_import", {"filepath": "filepath", "scale": "scale"}),
    "STL": ("import_mesh.stl", {"filepath": "filepath", "global_scale": "scale"}),
}

_EXPORTERS = {
    "FBX": ("export_scene.fbx", {"filepath": "filepath", "use_selection": "use_selection", "apply_unit_scale": "_skip"}),
    "OBJ": ("export_scene.obj", {"filepath": "filepath", "use_selection": "use_selection"}),
    "GLTF": ("export_scene.gltf", {"filepath": "filepath", "use_selection": "use_selection"}),
    "USD": ("wm.usd_export", {"filepath": "filepath", "selected_objects_only": "use_selection"}),
    "STL": ("export_mesh.stl", {"filepath": "filepath", "use_selection": "use_selection"}),
}


def _call_op(op_path: str, kwargs: dict) -> None:
    group, fn = op_path.split(".", 1)
    getattr(getattr(bpy.ops, group), fn)(**kwargs)


@register("io.import")
def import_(params: dict) -> dict:
    fmt = params.get("format")
    spec = _IMPORTERS.get(fmt)
    if not spec:
        raise ValidationError(f"unsupported import format: {fmt}")
    op_path, mapping = spec
    fp = safe_path(params.get("filepath", ""))
    kwargs = {"filepath": fp}
    if "scale" in params and params["scale"] is not None:
        scale_param = next((k for k, v in mapping.items() if v == "scale"), None)
        if scale_param:
            kwargs[scale_param] = float(params["scale"])
    try:
        _call_op(op_path, kwargs)
    except Exception as exc:
        raise BlenderRuntimeError(f"import failed: {exc}") from exc

    if params.get("collection"):
        coll = bpy.data.collections.get(params["collection"])
        if not coll:
            coll = bpy.data.collections.new(params["collection"])
            bpy.context.scene.collection.children.link(coll)
        for o in bpy.context.selected_objects:
            for c in list(o.users_collection):
                c.objects.unlink(o)
            coll.objects.link(o)

    return {"format": fmt, "filepath": fp, "imported": [o.name for o in bpy.context.selected_objects]}


@register("io.export")
def export_(params: dict) -> dict:
    fmt = params.get("format")
    spec = _EXPORTERS.get(fmt)
    if not spec:
        raise ValidationError(f"unsupported export format: {fmt}")
    op_path, mapping = spec
    fp = safe_path(params.get("filepath", ""))
    use_selection = bool(params.get("use_selection", False))
    kwargs = {"filepath": fp}
    sel_param = next((k for k, v in mapping.items() if v == "use_selection"), None)
    if sel_param:
        kwargs[sel_param] = use_selection
    try:
        _call_op(op_path, kwargs)
    except Exception as exc:
        raise BlenderRuntimeError(f"export failed: {exc}") from exc
    return {"format": fmt, "filepath": fp, "use_selection": use_selection}
