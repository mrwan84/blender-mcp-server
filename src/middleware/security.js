import { SecurityError } from '../utils/errors.js';
import { resolveSafePath } from '../utils/paths.js';

/**
 * Default operator allowlist — used when BLENDER_OPERATOR_ALLOWLIST is empty.
 * These are bpy.ops paths exposed via the execute_blender_operator tool.
 *
 * Notably absent: anything that loads/runs arbitrary Python (text editor ops,
 * script ops), anything that touches the filesystem outside saving, anything
 * that crashes Blender on bad input.
 */
export const DEFAULT_OPERATOR_ALLOWLIST = Object.freeze([
  // Object-level
  'object.select_all',
  'object.delete',
  'object.duplicate',
  'object.duplicate_move',
  'object.parent_set',
  'object.parent_clear',
  'object.join',
  'object.shade_smooth',
  'object.shade_flat',
  'object.transform_apply',
  'object.location_clear',
  'object.rotation_clear',
  'object.scale_clear',
  'object.origin_set',
  'object.modifier_apply',
  'object.modifier_remove',
  'object.convert',
  // Mesh primitives
  'mesh.primitive_cube_add',
  'mesh.primitive_uv_sphere_add',
  'mesh.primitive_ico_sphere_add',
  'mesh.primitive_plane_add',
  'mesh.primitive_cylinder_add',
  'mesh.primitive_cone_add',
  'mesh.primitive_torus_add',
  'mesh.primitive_monkey_add',
  // Light / camera primitives
  'object.light_add',
  'object.camera_add',
  'object.empty_add',
  'object.text_add',
  'curve.primitive_bezier_curve_add',
  'curve.primitive_nurbs_curve_add',
  // Mesh edit
  'mesh.extrude_region_move',
  'mesh.inset',
  'mesh.bevel',
  'mesh.subdivide',
  'mesh.merge',
  'mesh.dissolve_verts',
  'mesh.dissolve_edges',
  'mesh.dissolve_faces',
  'mesh.quads_convert_to_tris',
  'mesh.decimate',
  'mesh.separate',
  'mesh.select_all',
  // Animation
  'anim.keyframe_insert',
  'anim.keyframe_delete',
  'screen.animation_play',
  'screen.animation_cancel',
  // Render
  'render.render',
  'render.opengl',
  // File
  'wm.save_as_mainfile',
  'wm.save_mainfile',
  'wm.open_mainfile',
  'wm.read_homefile',
  // Edit-mode toggling
  'object.editmode_toggle',
  'object.mode_set',
  // Undo / redo
  'ed.undo',
  'ed.redo',
  // Import / export
  'import_scene.fbx',
  'import_scene.obj',
  'import_scene.gltf',
  'wm.alembic_import',
  'wm.usd_import',
  'import_mesh.stl',
  'export_scene.fbx',
  'export_scene.obj',
  'export_scene.gltf',
  'wm.alembic_export',
  'wm.usd_export',
  'export_mesh.stl',
]);

/**
 * Determine the effective allowlist: user override if non-empty, else the
 * default. Empty user override = use defaults (a UX choice; users who want
 * to deny everything should set BLENDER_ENABLE_RUN_PYTHON=false and not
 * expose execute_blender_operator).
 *
 * @param {string[]} userAllowlist
 */
export const effectiveOperatorAllowlist = (userAllowlist) =>
  userAllowlist.length > 0 ? userAllowlist : DEFAULT_OPERATOR_ALLOWLIST;

/**
 * Throw if the requested bpy.ops path isn't on the allowlist.
 * @param {string} op  e.g. "mesh.primitive_cube_add"
 * @param {string[]} allowlist
 */
export const assertOperatorAllowed = (op, allowlist) => {
  if (typeof op !== 'string' || op.length === 0) {
    throw new SecurityError('Operator must be a non-empty string');
  }
  // Permit explicit prefix wildcards e.g. "object.*"
  for (const allowed of allowlist) {
    if (allowed === op) return;
    if (allowed.endsWith('.*') && op.startsWith(allowed.slice(0, -1))) return;
  }
  throw new SecurityError(`Operator '${op}' is not on the allowlist`, { op });
};

/**
 * Convenience wrapper around resolveSafePath used inside tool handlers
 * that take a `path` argument.
 *
 * @param {string} requested
 * @param {string | null} projectRoot
 */
export const safePath = (requested, projectRoot) => resolveSafePath(requested, projectRoot);
