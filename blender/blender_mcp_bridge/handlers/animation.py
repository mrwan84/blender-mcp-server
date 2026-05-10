"""Animation handlers."""

import bpy

from core.dispatcher import register
from core.errors import NotFoundError, BlenderRuntimeError


def _obj(name: str) -> bpy.types.Object:
    o = bpy.data.objects.get(name)
    if not o:
        raise NotFoundError(f"object not found: {name}")
    return o


@register("animation.list")
def list_animations(params: dict) -> dict:
    inc_actions = bool(params.get("include_actions", True))
    inc_nla = bool(params.get("include_nla", True))
    inc_kf = bool(params.get("include_keyframes", False))
    obj_name = params.get("object")

    actions = []
    if inc_actions:
        for a in bpy.data.actions:
            actions.append(
                {
                    "name": a.name,
                    "frame_range": [float(a.frame_range[0]), float(a.frame_range[1])],
                    "fcurves": len(a.fcurves),
                }
            )

    nla = []
    obj_iter = [bpy.data.objects.get(obj_name)] if obj_name else bpy.data.objects
    if inc_nla:
        for o in obj_iter:
            if not o or not o.animation_data:
                continue
            for tr in o.animation_data.nla_tracks:
                strips = [
                    {
                        "name": s.name,
                        "action": s.action.name if s.action else None,
                        "frame_start": float(s.frame_start),
                        "frame_end": float(s.frame_end),
                    }
                    for s in tr.strips
                ]
                nla.append({"object": o.name, "track": tr.name, "strips": strips})

    keyframes = []
    if inc_kf:
        for o in obj_iter:
            if not o or not o.animation_data or not o.animation_data.action:
                continue
            for fc in o.animation_data.action.fcurves:
                keyframes.append(
                    {
                        "object": o.name,
                        "data_path": fc.data_path,
                        "array_index": int(fc.array_index),
                        "points": [
                            [float(k.co.x), float(k.co.y)] for k in fc.keyframe_points
                        ],
                    }
                )

    return {"actions": actions, "nla": nla, "keyframes": keyframes}


@register("animation.get_timeline")
def get_timeline(_params: dict) -> dict:
    s = bpy.context.scene
    return {
        "frame_start": int(s.frame_start),
        "frame_end": int(s.frame_end),
        "current_frame": int(s.frame_current),
        "fps": int(s.render.fps),
    }


@register("animation.set_keyframe")
def set_keyframe(params: dict) -> dict:
    obj = _obj(params.get("object"))
    data_path = params.get("data_path") or ""
    frame = int(params.get("frame", 0))
    index = params.get("index")
    interp = params.get("interpolation")

    if "value" in params:
        try:
            cur = obj
            parts = data_path.split(".")
            for p in parts[:-1]:
                cur = getattr(cur, p)
            attr = parts[-1]
            if index is not None:
                arr = getattr(cur, attr)
                arr[int(index)] = params["value"]
                setattr(cur, attr, arr)
            else:
                setattr(cur, attr, params["value"])
        except Exception as exc:
            raise BlenderRuntimeError(f"unable to set value at {data_path}: {exc}") from exc

    kwargs = {"data_path": data_path, "frame": frame}
    if index is not None:
        kwargs["index"] = int(index)
    obj.keyframe_insert(**kwargs)

    if interp and obj.animation_data and obj.animation_data.action:
        for fc in obj.animation_data.action.fcurves:
            if fc.data_path != data_path:
                continue
            for kp in fc.keyframe_points:
                if int(kp.co.x) == frame:
                    kp.interpolation = interp

    return {"object": obj.name, "data_path": data_path, "frame": frame}


@register("animation.delete_keyframe")
def delete_keyframe(params: dict) -> dict:
    obj = _obj(params.get("object"))
    data_path = params.get("data_path") or ""
    frame = int(params.get("frame", 0))
    index = params.get("index")
    kwargs = {"data_path": data_path, "frame": frame}
    if index is not None:
        kwargs["index"] = int(index)
    obj.keyframe_delete(**kwargs)
    return {"object": obj.name, "data_path": data_path, "frame": frame}


@register("animation.play")
def play(params: dict) -> dict:
    bpy.ops.screen.animation_play(reverse=bool(params.get("reverse", False)))
    return {"playing": True}


@register("animation.pause")
def pause(_params: dict) -> dict:
    bpy.ops.screen.animation_play()  # toggles
    return {"playing": False}


@register("animation.stop")
def stop(_params: dict) -> dict:
    bpy.ops.screen.animation_cancel(restore_frame=True)
    return {"playing": False}


@register("animation.set_timeline")
def set_timeline(params: dict) -> dict:
    s = bpy.context.scene
    if "frame_start" in params:
        s.frame_start = int(params["frame_start"])
    if "frame_end" in params:
        s.frame_end = int(params["frame_end"])
    if "current_frame" in params:
        s.frame_current = int(params["current_frame"])
    if "fps" in params:
        s.render.fps = int(params["fps"])
    return {
        "frame_start": int(s.frame_start),
        "frame_end": int(s.frame_end),
        "current_frame": int(s.frame_current),
        "fps": int(s.render.fps),
    }
