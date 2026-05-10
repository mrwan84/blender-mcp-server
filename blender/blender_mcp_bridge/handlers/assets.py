"""Asset library handlers."""

import os

import bpy

from core.dispatcher import register
from core.errors import NotFoundError, BlenderRuntimeError


def _libraries() -> list:
    """Return [ {name, path} ] for configured asset libraries."""
    try:
        prefs = bpy.context.preferences.filepaths.asset_libraries
    except Exception:
        return []
    return [{"name": lib.name, "path": lib.path} for lib in prefs]


def _scan_library(path: str, type_filter: str = "ALL", limit: int = 1000) -> list[dict]:
    """Walk a library path for .blend files and pull asset names from each.

    Note: scanning is best-effort. Without `bpy.types.AssetCatalogPath`-style
    metadata access, we report .blend filenames as a coarse approximation;
    fine-grained asset enumeration requires opening each file (expensive).
    """
    out: list[dict] = []
    if not os.path.isdir(path):
        return out
    for root, _dirs, files in os.walk(path):
        for f in files:
            if not f.endswith(".blend"):
                continue
            full = os.path.join(root, f)
            out.append(
                {
                    "library_path": path,
                    "blend_file": full,
                    "name": os.path.splitext(f)[0],
                    "type": type_filter if type_filter != "ALL" else "OBJECT",
                }
            )
            if len(out) >= limit:
                return out
    return out


@register("assets.list")
def list_assets(params: dict) -> dict:
    type_filter = params.get("type", "ALL")
    library = params.get("library")
    libs = _libraries()
    if library:
        libs = [lib for lib in libs if lib["name"] == library]
    items = []
    for lib in libs:
        items.extend(_scan_library(lib["path"], type_filter, 500))
    return {"libraries": libs, "items": items, "count": len(items)}


@register("assets.search")
def search(params: dict) -> dict:
    query = (params.get("query") or "").lower()
    library = params.get("library")
    limit = int(params.get("limit", 50))
    libs = _libraries()
    if library:
        libs = [lib for lib in libs if lib["name"] == library]
    matches: list[dict] = []
    for lib in libs:
        for item in _scan_library(lib["path"], "ALL", 5000):
            if query in item["name"].lower():
                matches.append(item)
                if len(matches) >= limit:
                    break
        if len(matches) >= limit:
            break
    return {"query": query, "matches": matches, "count": len(matches)}


@register("assets.import")
def import_asset(params: dict) -> dict:
    library_name = params.get("library") or ""
    asset_name = params.get("asset") or ""
    type_ = params.get("type") or "OBJECT"
    link = bool(params.get("link", False))

    libs = _libraries()
    lib = next((l for l in libs if l["name"] == library_name), None)
    if not lib:
        raise NotFoundError(f"asset library not found: {library_name}")

    matches = _scan_library(lib["path"], type_, 5000)
    blend = next((m for m in matches if m["name"] == asset_name), None)
    if not blend:
        raise NotFoundError(f"asset not found: {asset_name}")

    section_map = {
        "OBJECT": "Object",
        "MATERIAL": "Material",
        "WORLD": "World",
        "COLLECTION": "Collection",
        "NODE_TREE": "NodeTree",
        "POSE": "Action",
        "BRUSH": "Brush",
    }
    section = section_map.get(type_, "Object")

    try:
        bpy.ops.wm.append(
            filepath=os.path.join(blend["blend_file"], section, asset_name),
            directory=os.path.join(blend["blend_file"], section) + os.sep,
            filename=asset_name,
            link=link,
        )
    except Exception as exc:
        raise BlenderRuntimeError(f"asset import failed: {exc}") from exc

    return {"library": library_name, "asset": asset_name, "type": type_, "linked": link}
