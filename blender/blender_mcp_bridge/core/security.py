"""Security helpers for the Blender bridge."""

import os
from typing import Iterable

from .errors import SecurityError


def project_root() -> str | None:
    p = os.environ.get("BLENDER_PROJECT_ROOT")
    return p if p else None


def safe_path(requested: str) -> str:
    """Resolve `requested` and ensure it stays inside BLENDER_PROJECT_ROOT.

    With no BLENDER_PROJECT_ROOT, path containment is disabled (development
    only). The Node side does the same check first, so this is defense in
    depth.
    """
    if not requested or not isinstance(requested, str):
        raise SecurityError("path must be a non-empty string")
    norm = os.path.normpath(requested)
    root = project_root()
    if not root:
        return os.path.abspath(norm)
    abs_root = os.path.abspath(root)
    abs_path = (
        os.path.abspath(norm) if os.path.isabs(norm) else os.path.abspath(os.path.join(abs_root, norm))
    )
    if os.path.commonpath([abs_root, abs_path]) != abs_root:
        raise SecurityError(
            "path escapes project root", {"requested": requested, "projectRoot": abs_root}
        )
    return abs_path


def operator_allowlist() -> list[str]:
    raw = os.environ.get("BLENDER_OPERATOR_ALLOWLIST", "")
    return [s.strip() for s in raw.split(",") if s.strip()]


def assert_operator_allowed(op: str, allowlist: Iterable[str]) -> None:
    """Raise SecurityError if `op` is not on the allowlist."""
    if not isinstance(op, str) or not op:
        raise SecurityError("operator must be a non-empty string")
    for allowed in allowlist:
        if allowed == op:
            return
        if allowed.endswith(".*") and op.startswith(allowed[:-1]):
            return
    raise SecurityError(f"operator '{op}' is not on the allowlist", {"op": op})
