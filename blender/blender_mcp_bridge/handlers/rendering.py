"""Rendering handlers."""

import threading
import time

import bpy

from core.dispatcher import register
from core.errors import NotFoundError, BlenderRuntimeError
from core.security import safe_path
from core import serializer as ser


# In-memory render status. Updated from event_bus handlers + here.
_status = {
    "active": False,
    "phase": None,
    "frame": None,
    "started_at": None,
    "last_update_at": None,
}


def _set_phase(phase: str, frame: int | None = None) -> None:
    _status["phase"] = phase
    _status["last_update_at"] = time.time()
    if frame is not None:
        _status["frame"] = frame
    if phase in ("complete", "cancel"):
        _status["active"] = False


def _apply_render_settings(scene, params: dict) -> None:
    r = scene.render
    if "engine" in params and params["engine"]:
        r.engine = params["engine"]
    if "resolution_x" in params and params["resolution_x"]:
        r.resolution_x = int(params["resolution_x"])
    if "resolution_y" in params and params["resolution_y"]:
        r.resolution_y = int(params["resolution_y"])
    if "resolution_percentage" in params and params["resolution_percentage"]:
        r.resolution_percentage = int(params["resolution_percentage"])
    if "samples" in params and params["samples"]:
        if r.engine == "CYCLES" and hasattr(scene, "cycles"):
            scene.cycles.samples = int(params["samples"])
        else:
            try:
                scene.eevee.taa_render_samples = int(params["samples"])
            except Exception:
                pass
    if "use_gpu" in params and r.engine == "CYCLES" and hasattr(scene, "cycles"):
        scene.cycles.device = "GPU" if params["use_gpu"] else "CPU"
    if "file_format" in params:
        r.image_settings.file_format = params["file_format"]


@register("rendering.get_settings")
def get_settings(_params: dict) -> dict:
    return ser.serialize_render_settings(bpy.context.scene)


@register("rendering.render_scene")
def render_scene(params: dict) -> dict:
    scene_name = params.get("scene")
    scene = bpy.data.scenes.get(scene_name) if scene_name else bpy.context.scene
    if not scene:
        raise NotFoundError(f"scene not found: {scene_name}")
    if "camera" in params and params["camera"]:
        cam = bpy.data.objects.get(params["camera"])
        if cam:
            scene.camera = cam
    _apply_render_settings(scene, params)

    output = safe_path(params.get("output_path", ""))
    scene.render.filepath = output

    background = bool(params.get("background", False))
    _status.update(
        {"active": True, "phase": "queued", "frame": scene.frame_current, "started_at": time.time()}
    )

    if background:
        # Kick off in a background thread; the main thread is freed after this
        # call returns. Render still runs on the main thread when bpy schedules
        # it, so this is a workaround — using `bpy.app.timers.register` to fire
        # the operator on the next tick.
        def _kick():
            time.sleep(0.05)
            try:
                bpy.app.timers.register(_run_still, first_interval=0.05)
            except Exception as exc:
                _status.update({"active": False, "phase": "error"})
                print(f"[blender-mcp] background render schedule failed: {exc}")

        def _run_still():
            try:
                bpy.ops.render.render(write_still=True)
            finally:
                _set_phase("complete")
            return None  # don't reschedule

        threading.Thread(target=_kick, daemon=True).start()
        return {"queued": True, "output": output, "background": True}

    try:
        bpy.ops.render.render(write_still=True)
        _set_phase("complete")
        return {"output": output, "background": False}
    except Exception as exc:
        _set_phase("error")
        raise BlenderRuntimeError(f"render failed: {exc}") from exc


@register("rendering.render_animation")
def render_animation(params: dict) -> dict:
    scene_name = params.get("scene")
    scene = bpy.data.scenes.get(scene_name) if scene_name else bpy.context.scene
    if not scene:
        raise NotFoundError(f"scene not found: {scene_name}")
    if "frame_start" in params and params["frame_start"] is not None:
        scene.frame_start = int(params["frame_start"])
    if "frame_end" in params and params["frame_end"] is not None:
        scene.frame_end = int(params["frame_end"])
    if "frame_step" in params:
        scene.frame_step = int(params["frame_step"])
    _apply_render_settings(scene, params)
    output = safe_path(params.get("output_path", ""))
    scene.render.filepath = output

    background = bool(params.get("background", True))
    _status.update(
        {"active": True, "phase": "queued", "frame": scene.frame_start, "started_at": time.time()}
    )
    if background:
        def _run_anim():
            try:
                bpy.ops.render.render(animation=True)
            finally:
                _set_phase("complete")
            return None

        bpy.app.timers.register(_run_anim, first_interval=0.05)
        return {"queued": True, "output": output, "background": True}
    try:
        bpy.ops.render.render(animation=True)
        _set_phase("complete")
        return {"output": output, "background": False}
    except Exception as exc:
        _set_phase("error")
        raise BlenderRuntimeError(f"animation render failed: {exc}") from exc


@register("rendering.viewport_render")
def viewport_render(params: dict) -> dict:
    output = safe_path(params.get("output_path", ""))
    shading = params.get("shading", "MATERIAL")

    found_view = False
    for area in bpy.context.screen.areas if bpy.context.screen else []:
        if area.type == "VIEW_3D":
            with bpy.context.temp_override(area=area):
                space = area.spaces.active
                old_type = space.shading.type
                space.shading.type = shading
                try:
                    if "resolution_x" in params and params["resolution_x"]:
                        bpy.context.scene.render.resolution_x = int(params["resolution_x"])
                    if "resolution_y" in params and params["resolution_y"]:
                        bpy.context.scene.render.resolution_y = int(params["resolution_y"])
                    bpy.context.scene.render.filepath = output
                    bpy.ops.render.opengl(write_still=True)
                    found_view = True
                finally:
                    space.shading.type = old_type
            break
    if not found_view:
        # Headless fallback: do an OpenGL render anyway (will use offscreen).
        bpy.context.scene.render.filepath = output
        bpy.ops.render.opengl(write_still=True)
    return {"output": output}


@register("rendering.get_status")
def get_status(_params: dict) -> dict:
    return dict(_status)


@register("rendering.cancel")
def cancel(_params: dict) -> dict:
    try:
        # bpy doesn't expose a clean cancel; setting a flag is the conventional path.
        # We at least mark our local status.
        _status.update({"active": False, "phase": "cancel"})
        return {"cancelled": True}
    except Exception as exc:
        raise BlenderRuntimeError(f"cancel failed: {exc}") from exc
