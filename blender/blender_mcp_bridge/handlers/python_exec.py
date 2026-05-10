"""Sandboxed Python execution + agent utilities (undo/redo/logs/docs)."""

from __future__ import annotations

import ast
import io
import json
import os
import sys
import threading
from collections import deque
from contextlib import redirect_stdout, redirect_stderr
from typing import Any

import bpy

from core.dispatcher import register
from core.errors import SecurityError, ValidationError, BlenderRuntimeError
from core.security import operator_allowlist, assert_operator_allowed


# === Sandboxed Python ======================================================

# Names blocked anywhere in the AST. The intent is "no I/O of your own, no
# escape from the bpy-only sandbox".
_BLOCKED_NAMES = {
    "open",
    "exec",
    "eval",
    "compile",
    "__import__",
    "__builtins__",
    "globals",
    "locals",
    "vars",
    "input",
    "memoryview",
    "exit",
    "quit",
    "help",
}

# Modules an agent cannot reach by attribute traversal even though we don't allow imports.
_BLOCKED_TOP_NAMES = {"os", "sys", "subprocess", "socket", "urllib", "http", "shutil", "ctypes", "importlib"}


class _SandboxValidator(ast.NodeVisitor):
    def visit_Import(self, node):  # noqa: N802
        raise SecurityError("imports are not allowed in run_python")

    def visit_ImportFrom(self, node):  # noqa: N802
        raise SecurityError("imports are not allowed in run_python")

    def visit_Attribute(self, node):  # noqa: N802
        if isinstance(node.attr, str) and node.attr.startswith("__") and node.attr.endswith("__"):
            raise SecurityError(f"dunder attribute access not allowed: {node.attr}")
        self.generic_visit(node)

    def visit_Name(self, node):  # noqa: N802
        if node.id in _BLOCKED_NAMES:
            raise SecurityError(f"name not allowed in run_python: {node.id}")
        if node.id in _BLOCKED_TOP_NAMES:
            raise SecurityError(f"module/name not allowed in run_python: {node.id}")
        self.generic_visit(node)


def _validate_ast(source: str) -> ast.AST:
    try:
        tree = ast.parse(source, mode="exec")
    except SyntaxError as exc:
        raise ValidationError(f"syntax error: {exc}") from exc
    _SandboxValidator().visit(tree)
    return tree


@register("agent.run_python")
def run_python(params: dict) -> dict:
    if os.environ.get("BLENDER_ENABLE_RUN_PYTHON", "false").lower() not in (
        "1",
        "true",
        "yes",
        "on",
    ):
        raise SecurityError("run_python is disabled (BLENDER_ENABLE_RUN_PYTHON=false)")

    code = params.get("code") or ""
    args = params.get("args") or {}
    return_stdout = bool(params.get("return_stdout", True))
    timeout_ms = int(params.get("timeout_ms", 10_000))

    tree = _validate_ast(code)

    # Restricted globals: only builtins we deem safe + bpy + a frozen `args`.
    safe_builtins = {
        k: __builtins__[k] if isinstance(__builtins__, dict) else getattr(__builtins__, k)
        for k in (
            "abs",
            "all",
            "any",
            "bool",
            "dict",
            "enumerate",
            "filter",
            "float",
            "int",
            "len",
            "list",
            "map",
            "max",
            "min",
            "print",
            "range",
            "repr",
            "round",
            "set",
            "sorted",
            "str",
            "sum",
            "tuple",
            "zip",
        )
    }
    sandboxed_globals: dict[str, Any] = {
        "__builtins__": safe_builtins,
        "bpy": bpy,
        "args": dict(args),
    }
    sandboxed_locals: dict[str, Any] = {}

    code_obj = compile(tree, filename="<run_python>", mode="exec")

    out_buf = io.StringIO()
    err_buf = io.StringIO()
    result_holder: dict[str, Any] = {}

    def _runner():
        try:
            with redirect_stdout(out_buf), redirect_stderr(err_buf):
                exec(code_obj, sandboxed_globals, sandboxed_locals)  # noqa: S102
            result_holder["result"] = sandboxed_locals.get("result")
        except Exception as exc:  # pragma: no cover
            result_holder["error"] = f"{type(exc).__name__}: {exc}"

    t = threading.Thread(target=_runner, daemon=True)
    t.start()
    t.join(timeout=timeout_ms / 1000.0)
    if t.is_alive():
        # Best-effort timeout — Python can't kill the thread, so we accept that
        # the script may keep running until it returns. Reporting the timeout
        # is still useful as feedback.
        return {
            "timed_out": True,
            "stdout": out_buf.getvalue() if return_stdout else None,
            "stderr": err_buf.getvalue(),
        }

    if "error" in result_holder:
        raise BlenderRuntimeError(result_holder["error"])

    return {
        "result": _coerce_jsonable(result_holder.get("result")),
        "stdout": out_buf.getvalue() if return_stdout else None,
        "stderr": err_buf.getvalue(),
        "timed_out": False,
    }


def _coerce_jsonable(v: Any):
    try:
        json.dumps(v)
        return v
    except Exception:
        return repr(v)


# === Operator execution =====================================================


@register("agent.execute_operator")
def execute_operator(params: dict) -> dict:
    op = params.get("operator") or ""
    args = params.get("args") or {}
    override = params.get("override_context")

    allowlist = operator_allowlist() or _BUILTIN_OP_ALLOWLIST
    assert_operator_allowed(op, allowlist)

    group, fn = op.split(".", 1)
    callable_op = getattr(getattr(bpy.ops, group), fn)
    try:
        if override:
            with bpy.context.temp_override(**override):
                callable_op(**args)
        else:
            callable_op(**args)
    except Exception as exc:
        raise BlenderRuntimeError(f"operator '{op}' failed: {exc}") from exc
    return {"operator": op, "ok": True}


# Built-in fallback (must match the Node side's DEFAULT_OPERATOR_ALLOWLIST).
_BUILTIN_OP_ALLOWLIST = (
    "object.select_all",
    "object.delete",
    "object.duplicate",
    "object.duplicate_move",
    "object.parent_set",
    "object.parent_clear",
    "object.join",
    "object.shade_smooth",
    "object.shade_flat",
    "object.transform_apply",
    "object.location_clear",
    "object.rotation_clear",
    "object.scale_clear",
    "object.origin_set",
    "object.modifier_apply",
    "object.modifier_remove",
    "object.convert",
    "mesh.primitive_cube_add",
    "mesh.primitive_uv_sphere_add",
    "mesh.primitive_ico_sphere_add",
    "mesh.primitive_plane_add",
    "mesh.primitive_cylinder_add",
    "mesh.primitive_cone_add",
    "mesh.primitive_torus_add",
    "mesh.primitive_monkey_add",
    "object.light_add",
    "object.camera_add",
    "object.empty_add",
    "object.text_add",
    "curve.primitive_bezier_curve_add",
    "curve.primitive_nurbs_curve_add",
    "mesh.extrude_region_move",
    "mesh.inset",
    "mesh.bevel",
    "mesh.subdivide",
    "mesh.merge",
    "mesh.dissolve_verts",
    "mesh.dissolve_edges",
    "mesh.dissolve_faces",
    "mesh.quads_convert_to_tris",
    "mesh.decimate",
    "mesh.separate",
    "mesh.select_all",
    "anim.keyframe_insert",
    "anim.keyframe_delete",
    "screen.animation_play",
    "screen.animation_cancel",
    "render.render",
    "render.opengl",
    "wm.save_as_mainfile",
    "wm.save_mainfile",
    "wm.open_mainfile",
    "wm.read_homefile",
    "object.editmode_toggle",
    "object.mode_set",
    "ed.undo",
    "ed.redo",
    "import_scene.fbx",
    "import_scene.obj",
    "import_scene.gltf",
    "wm.alembic_import",
    "wm.usd_import",
    "import_mesh.stl",
    "export_scene.fbx",
    "export_scene.obj",
    "export_scene.gltf",
    "wm.alembic_export",
    "wm.usd_export",
    "export_mesh.stl",
)


# === Undo / Redo ============================================================


@register("agent.undo")
def undo(params: dict) -> dict:
    steps = int(params.get("steps", 1))
    for _ in range(steps):
        try:
            bpy.ops.ed.undo()
        except Exception as exc:
            raise BlenderRuntimeError(f"undo failed: {exc}") from exc
    return {"steps": steps}


@register("agent.redo")
def redo(params: dict) -> dict:
    steps = int(params.get("steps", 1))
    for _ in range(steps):
        try:
            bpy.ops.ed.redo()
        except Exception as exc:
            raise BlenderRuntimeError(f"redo failed: {exc}") from exc
    return {"steps": steps}


# === Console logs ===========================================================

# A tiny in-process ring buffer of recent stderr writes. We hijack sys.stderr
# at module import time. Blender already writes a lot to stderr — this gives
# the Node side a way to peek at it.

_LOG_BUFFER: deque[tuple[float, str]] = deque(maxlen=2_000)


class _TeeStderr:
    def __init__(self, original):
        self._original = original

    def write(self, s):
        try:
            import time

            _LOG_BUFFER.append((time.time(), s))
        finally:
            try:
                self._original.write(s)
            except Exception:
                pass

    def flush(self):
        try:
            self._original.flush()
        except Exception:
            pass


# Install once
if not getattr(sys.stderr, "_blender_mcp_tee", False):
    tee = _TeeStderr(sys.stderr)
    tee._blender_mcp_tee = True  # marker
    sys.stderr = tee


@register("agent.get_logs")
def get_logs(params: dict) -> dict:
    limit = int(params.get("limit", 500))
    items = list(_LOG_BUFFER)[-limit:]
    return {
        "lines": [{"ts": ts, "text": txt} for ts, txt in items],
        "count": len(items),
    }


# === Doc search =============================================================

# Offline doc index path. We expect a JSON list of {title, path, summary}
# bundled with the addon under `blender/docs/index.json`. If absent, we fall
# back to a tiny stub so the tool always returns *something*.

def _load_doc_index() -> list[dict]:
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    path = os.path.join(here, "docs", "index.json")
    if not os.path.exists(path):
        return [
            {
                "title": "bpy.ops.mesh.primitive_cube_add",
                "path": "bpy.ops.mesh.html#bpy.ops.mesh.primitive_cube_add",
                "summary": "Construct a cube mesh and link it to the active object.",
            },
            {
                "title": "bpy.types.Material",
                "path": "bpy.types.Material.html",
                "summary": "Material data-block describing the surface shading of an object.",
            },
        ]
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


@register("agent.search_docs")
def search_docs(params: dict) -> dict:
    q = (params.get("query") or "").lower()
    limit = int(params.get("limit", 10))
    docs = _load_doc_index()
    matches = []
    for d in docs:
        hay = (d.get("title", "") + " " + d.get("summary", "")).lower()
        if q in hay:
            matches.append(d)
            if len(matches) >= limit:
                break
    return {"query": q, "results": matches, "count": len(matches)}
