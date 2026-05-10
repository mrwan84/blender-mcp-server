"""Camera handlers."""

import bpy

from core.dispatcher import register
from core.errors import NotFoundError, ValidationError
from core import serializer as ser


def _cam(name: str) -> bpy.types.Object:
    o = bpy.data.objects.get(name)
    if not o:
        raise NotFoundError(f"object not found: {name}")
    if o.type != "CAMERA":
        raise ValidationError(f"object '{name}' is not a camera")
    return o


@register("camera.create")
def create(params: dict) -> dict:
    location = tuple(params.get("location", (0.0, -5.0, 1.6)))
    rotation = tuple(params.get("rotation_euler", (1.5708, 0.0, 0.0)))
    bpy.ops.object.camera_add(location=location, rotation=rotation)
    obj = bpy.context.object
    if "name" in params and params["name"]:
        obj.name = params["name"]
    cam = obj.data
    cam.type = params.get("type", "PERSP")
    if "lens" in params and params["lens"]:
        cam.lens = float(params["lens"])
    if "ortho_scale" in params and params["ortho_scale"]:
        cam.ortho_scale = float(params["ortho_scale"])
    if params.get("collection"):
        coll = bpy.data.collections.get(params["collection"])
        if coll and obj.name not in coll.objects:
            for c in list(obj.users_collection):
                c.objects.unlink(obj)
            coll.objects.link(obj)
    return ser.serialize_camera(obj)


@register("camera.set_active")
def set_active(params: dict) -> dict:
    cam = _cam(params.get("name") or "")
    bpy.context.scene.camera = cam
    return {"active": cam.name}


@register("camera.move")
def move(params: dict) -> dict:
    cam = _cam(params.get("name") or "")
    t = params.get("transform") or {}
    if "location" in t:
        cam.location = tuple(t["location"])
    if "rotation_euler" in t:
        cam.rotation_euler = tuple(t["rotation_euler"])
    if "scale" in t:
        cam.scale = tuple(t["scale"])
    return ser.serialize_camera(cam)


@register("camera.frame_selected")
def frame_selected(params: dict) -> dict:
    cam_name = params.get("camera")
    margin = float(params.get("margin", 0.1))
    if cam_name:
        cam = _cam(cam_name)
        bpy.context.scene.camera = cam

    # bpy.ops.view3d.camera_to_view_selected requires an active 3D viewport.
    # In headless contexts we fall back to manual centering on the bbox.
    found_view = False
    for area in bpy.context.screen.areas if bpy.context.screen else []:
        if area.type == "VIEW_3D":
            with bpy.context.temp_override(area=area):
                try:
                    bpy.ops.view3d.camera_to_view_selected()
                    found_view = True
                except Exception:
                    pass
            break
    if not found_view:
        # Headless fallback: compute world-space bounding box of selection and
        # nudge the camera back along -Y to roughly frame it.
        from mathutils import Vector

        sel = list(bpy.context.selected_objects)
        if sel and bpy.context.scene.camera:
            xs, ys, zs = [], [], []
            for o in sel:
                mw = o.matrix_world
                for corner in o.bound_box:
                    p = mw @ Vector(corner)
                    xs.append(p.x)
                    ys.append(p.y)
                    zs.append(p.z)
            if xs:
                cx = (max(xs) + min(xs)) / 2
                cy = (max(ys) + min(ys)) / 2
                cz = (max(zs) + min(zs)) / 2
                size = max(max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))
                bpy.context.scene.camera.location = (
                    cx,
                    cy - size * 2 * (1 + margin),
                    cz + size * 0.5,
                )
    return {"camera": bpy.context.scene.camera.name if bpy.context.scene.camera else None, "found_view": found_view}


@register("camera.set_properties")
def set_properties(params: dict) -> dict:
    cam = _cam(params.get("name") or "")
    c = cam.data
    for k in ("lens", "sensor_width", "sensor_height", "clip_start", "clip_end"):
        if k in params and params[k] is not None:
            setattr(c, k, float(params[k]))
    dof = params.get("dof") or {}
    if dof:
        c.dof.use_dof = bool(dof.get("use_dof", c.dof.use_dof))
        if "focus_distance" in dof:
            c.dof.focus_distance = float(dof["focus_distance"])
        if "aperture_fstop" in dof:
            c.dof.aperture_fstop = float(dof["aperture_fstop"])
        if "focus_object" in dof and dof["focus_object"]:
            target = bpy.data.objects.get(dof["focus_object"])
            if target:
                c.dof.focus_object = target
    return ser.serialize_camera(cam)
